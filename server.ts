/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  callCtx,
  generate,
  type GeminiError,
} from './server/nb3.ts';
import {
  createRateLimiter,
  getGeminiApiKey,
  isProductionRuntime,
  redactApiKey,
  requireAllowedOrigin,
  safeErrorStatus,
  stripBodyMiddleware,
} from './server/security.ts';
import {
  buildRenderPrompt,
  buildSitePrompt,
  CUT_PROMPTS,
  DEPTH_PROMPT,
  elementPrompt,
  MATERIALS,
  materialPrompt,
  PARTS_BY_SCENE,
  PARTS_PROMPT,
  platePrompt,
  relightPrompt,
  renovatePrompt,
  SEG_PROMPT,
  STYLES,
  type CutOp,
  type Scene,
  type VolumeInfo,
} from './shared/presets.ts';

const PORT = Number(process.env.PORT || 3000);
const PROJECTS_DIR = path.resolve(process.cwd(), 'projects');
const BUNDLED_PROJECTS = new Set(['default', 'lab']);
const ALLOWED_STATIC_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const ALLOWED_SCENES = new Set<Scene>(['building', 'interior', 'outdoor']);
const DATA_URL_RE = /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/;

const app = express();
app.set('trust proxy', 2);
app.disable('x-powered-by');

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use(express.json({ limit: '15mb' }));
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok' });
});
app.use('/api', stripBodyMiddleware);
app.use('/api', requireAllowedOrigin);

// Cancel upstream Gemini call if the client disconnects.
app.use('/api', (req, res, next) => {
  if (req.method !== 'POST') return next();
  const ctl = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) {
      ctl.abort();
    }
  });
  callCtx.run({ signal: ctl.signal }, next);
});

const geminiRateLimit = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 30,
  maxConcurrent: 8,
});

function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
}

// PNG colour type 4 or 6 indicates an alpha channel.
function pngHasAlpha(buf: Buffer): boolean {
  return buf.length > 26 && buf.readUInt32BE(0) === 0x89504e47 && (buf[25] === 6 || buf[25] === 4);
}

function toDataUrl(base64: string, mimeType: string | null | undefined): string {
  const safeMime =
    mimeType && /^image\/(?:png|jpeg|webp)$/.test(mimeType) ? mimeType : 'image/jpeg';
  return `data:${safeMime};base64,${base64}`;
}

function resolveBundledProjectFile(urlPath: string): string | null {
  const clean = urlPath.split('?')[0];
  if (!clean.startsWith('/files/')) return null;
  let rel: string;
  try {
    rel = decodeURIComponent(clean.slice('/files/'.length));
  } catch {
    return null;
  }
  if (!rel || rel.includes('\0') || rel.includes('\\') || rel.startsWith('/')) {
    return null;
  }
  const resolved = path.resolve(PROJECTS_DIR, rel);
  if (!resolved.startsWith(PROJECTS_DIR + path.sep)) return null;
  const ext = path.extname(resolved).toLowerCase();
  if (!ALLOWED_STATIC_EXT.has(ext)) return null;
  try {
    const st = fs.lstatSync(resolved);
    if (!st.isFile() || st.isSymbolicLink()) return null;
    const realRoot = fs.realpathSync(PROJECTS_DIR);
    const realFile = fs.realpathSync(resolved);
    if (!realFile.startsWith(realRoot + path.sep)) return null;
  } catch {
    return null;
  }
  return resolved;
}

function readInputImage(input: unknown): { data: string; mimeType: string } {
  if (typeof input !== 'string' || !input.trim()) {
    throw Object.assign(new Error('Missing image input.'), { status: 400 });
  }
  const trimmed = input.trim();
  const match = DATA_URL_RE.exec(trimmed);
  if (match) {
    const mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
    return { data: match[2], mimeType };
  }
  if (trimmed.startsWith('/files/')) {
    const file = resolveBundledProjectFile(trimmed);
    if (!file) {
      throw Object.assign(new Error('Invalid image path.'), { status: 400 });
    }
    const ext = path.extname(file).toLowerCase();
    const mimeType = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    return { data: fs.readFileSync(file).toString('base64'), mimeType };
  }
  throw Object.assign(new Error('Unsupported image input format.'), { status: 400 });
}

function sendApiError(res: Response, err: unknown): void {
  const e = err as GeminiError;
  const rawStatus = typeof e?.status === 'number' ? e.status : 500;
  const status = safeErrorStatus(rawStatus);
  if (status === 429 && e?.retryAfter) {
    res.setHeader('Retry-After', e.retryAfter);
  }
  const message = redactApiKey(err, getGeminiApiKey());
  res.status(status).json({ error: message });
}

function readBundledProjectJson(id: string): Record<string, unknown> | null {
  if (!BUNDLED_PROJECTS.has(id)) return null;
  const file = path.resolve(PROJECTS_DIR, id, 'project.json');
  if (!file.startsWith(PROJECTS_DIR + path.sep)) return null;
  try {
    const st = fs.lstatSync(file);
    if (!st.isFile() || st.isSymbolicLink()) return null;
    return JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/* ---------- Status ---------- */
app.get('/api/status', (_req: Request, res: Response) => {
  res.json({ status: 'ok' });
});

/* ---------- Read-only bundled starter projects + static starter assets ---------- */
app.get('/api/project/:id', (req: Request, res: Response) => {
  const id = String(req.params.id || '');
  const data = readBundledProjectJson(id);
  res.json(data);
});

// Stateless Cloud Run safety: user project edits are persisted client-side in IndexedDB.
app.put('/api/project/:id', (_req: Request, res: Response) => {
  res.json({ ok: true, persistence: 'client' });
});

app.get('/api/projects', (_req: Request, res: Response) => {
  const p = readBundledProjectJson('default');
  if (!p) {
    res.json([]);
    return;
  }
  const renders = Array.isArray(p.renders) ? (p.renders as Array<Record<string, unknown>>) : [];
  const cover = renders.find((r) => !r.parentId)?.url ?? null;
  res.json([
    {
      id: 'default',
      name: typeof p.projectName === 'string' && p.projectName ? p.projectName : 'Main project',
      renders: renders.length,
      cover,
      updated: Date.now(),
    },
  ]);
});

app.use('/files', (req: Request, res: Response) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }
  const file = resolveBundledProjectFile('/files' + req.path);
  if (!file) {
    res.status(404).json({ error: 'Not found.' });
    return;
  }
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.sendFile(path.relative(PROJECTS_DIR, file), { root: PROJECTS_DIR });
});

/* ---------- Render: gray-box + ID pass -> photoreal ---------- */
interface RenderBody {
  styleId?: string;
  settingId?: string;
  lightId?: string;
  weatherId?: string;
  seasonId?: string;
  extra?: string;
  aspect?: string;
  imageSize?: string;
  gray?: string;
  idmap?: string;
  volumes?: VolumeInfo[];
  site?: string;
  matchPhoto?: boolean;
}

app.post('/api/render', geminiRateLimit, async (req: Request, res: Response) => {
  const body = (req.body || {}) as RenderBody;
  try {
    const grayImg = readInputImage(body.gray);
    const idImg = readInputImage(body.idmap);
    const imgs = [grayImg, idImg];
    if (body.site) {
      imgs.unshift(readInputImage(body.site));
    }
    const volumes = Array.isArray(body.volumes) ? body.volumes.slice(0, 64) : [];
    const promptArgs = {
      styleId: String(body.styleId || 'mediterranean'),
      settingId: String(body.settingId || 'plaza'),
      lightId: String(body.lightId || 'golden'),
      weatherId: typeof body.weatherId === 'string' ? body.weatherId : undefined,
      seasonId: typeof body.seasonId === 'string' ? body.seasonId : undefined,
      extra: typeof body.extra === 'string' ? body.extra.slice(0, 2000) : undefined,
      volumes,
    };
    const prompt = body.site
      ? buildSitePrompt({ ...promptArgs, matchPhoto: body.matchPhoto !== false })
      : buildRenderPrompt(promptArgs);

    const r = await generate({
      prompt,
      images: imgs,
      aspectRatio: body.aspect,
      imageSize: body.imageSize || '2K',
    });
    const id = newId('r');
    res.json({
      id,
      url: toDataUrl(r.image!, r.mimeType),
      ms: r.ms,
      prompt,
    });
  } catch (err) {
    sendApiError(res, err);
  }
});

/* ---------- Layers: AI object-ID matte + depth map ---------- */
app.post('/api/analyze', geminiRateLimit, async (req: Request, res: Response) => {
  const { image, aspect } = (req.body || {}) as { image?: string; aspect?: string };
  try {
    const img = readInputImage(image);
    const run = async (prompt: string) => {
      const r = await generate({ prompt, images: [img], imageSize: '1K', aspectRatio: aspect });
      return toDataUrl(r.image!, r.mimeType);
    };
    const [seg, depth] = await Promise.all([run(SEG_PROMPT), run(DEPTH_PROMPT)]);
    res.json({ seg, depth });
  } catch (err) {
    sendApiError(res, err);
  }
});

app.post('/api/layer', geminiRateLimit, async (req: Request, res: Response) => {
  const { image, mask, kind, what, aspect } = (req.body || {}) as {
    image?: string;
    mask?: string;
    kind?: string;
    what?: string;
    aspect?: string;
  };
  try {
    if (kind !== 'element' && kind !== 'plate') {
      throw Object.assign(new Error('Invalid layer kind.'), { status: 400 });
    }
    const srcImg = readInputImage(image);
    const maskImg = readInputImage(mask);
    const safeWhat = typeof what === 'string' ? what.slice(0, 300) : '';
    const prompt = kind === 'plate' ? platePrompt(safeWhat) : elementPrompt(safeWhat);
    const r = await generate({
      prompt,
      images: [srcImg, maskImg],
      aspectRatio: aspect,
      imageSize: '2K',
    });
    const buf = Buffer.from(r.image!, 'base64');
    res.json({
      id: newId('l'),
      url: toDataUrl(r.image!, r.mimeType),
      mask: toDataUrl(maskImg.data, maskImg.mimeType),
      hasAlpha: pngHasAlpha(buf),
      ms: r.ms,
    });
  } catch (err) {
    sendApiError(res, err);
  }
});

/* ---------- Relight ---------- */
app.post('/api/relight', geminiRateLimit, async (req: Request, res: Response) => {
  const { image, lightId, weatherId, seasonId, extra, aspect } = (req.body || {}) as {
    image?: string;
    lightId?: string;
    weatherId?: string;
    seasonId?: string;
    extra?: string;
    aspect?: string;
  };
  try {
    const srcImg = readInputImage(image);
    const prompt = relightPrompt({
      lightId: String(lightId || 'golden'),
      weatherId: typeof weatherId === 'string' ? weatherId : undefined,
      seasonId: typeof seasonId === 'string' ? seasonId : undefined,
      extra: typeof extra === 'string' ? extra.slice(0, 1000) : undefined,
    });
    const r = await generate({
      prompt,
      images: [srcImg],
      aspectRatio: aspect,
      imageSize: '2K',
    });
    res.json({
      id: newId('r'),
      url: toDataUrl(r.image!, r.mimeType),
      ms: r.ms,
    });
  } catch (err) {
    sendApiError(res, err);
  }
});

/* ---------- Renovate: element matte, material swap, renovation ---------- */
app.post('/api/parts', geminiRateLimit, async (req: Request, res: Response) => {
  const { image, aspect, scene } = (req.body || {}) as {
    image?: string;
    aspect?: string;
    scene?: string;
  };
  try {
    const srcImg = readInputImage(image);
    const validScene: Scene =
      typeof scene === 'string' && ALLOWED_SCENES.has(scene as Scene)
        ? (scene as Scene)
        : 'building';
    const prompt = PARTS_BY_SCENE[validScene]?.prompt ?? PARTS_PROMPT;
    const r = await generate({
      prompt,
      images: [srcImg],
      aspectRatio: aspect,
      imageSize: '1K',
    });
    res.json({ url: toDataUrl(r.image!, r.mimeType) });
  } catch (err) {
    sendApiError(res, err);
  }
});

app.post('/api/material', geminiRateLimit, async (req: Request, res: Response) => {
  const { image, mask, materialId, custom, what, aspect } = (req.body || {}) as {
    image?: string;
    mask?: string;
    materialId?: string;
    custom?: string;
    what?: string;
    aspect?: string;
  };
  try {
    const srcImg = readInputImage(image);
    const maskImg = readInputImage(mask);
    const mat =
      (typeof custom === 'string' && custom.trim().slice(0, 300)) ||
      MATERIALS.find((m) => m.id === materialId)?.prompt;
    if (!mat) {
      throw Object.assign(new Error('No material specified.'), { status: 400 });
    }
    const prompt = materialPrompt(typeof what === 'string' ? what.slice(0, 300) : '', mat);
    const r = await generate({
      prompt,
      images: [srcImg, maskImg],
      aspectRatio: aspect,
      imageSize: '2K',
    });
    res.json({
      id: newId('r'),
      raw: toDataUrl(r.image!, r.mimeType),
      ms: r.ms,
    });
  } catch (err) {
    sendApiError(res, err);
  }
});

app.post('/api/renovate', geminiRateLimit, async (req: Request, res: Response) => {
  const { image, items, extra, aspect, scene, intensity, keep, styleId, mask } = (req.body ||
    {}) as {
    image?: string;
    items?: unknown;
    extra?: string;
    aspect?: string;
    scene?: string;
    intensity?: number;
    keep?: boolean;
    styleId?: string;
    mask?: string;
  };
  try {
    const srcImg = readInputImage(image);
    const images = [srcImg];
    if (mask) {
      images.push(readInputImage(mask));
    }
    const validScene: Scene =
      typeof scene === 'string' && ALLOWED_SCENES.has(scene as Scene)
        ? (scene as Scene)
        : 'building';
    const safeItems = Array.isArray(items)
      ? items.filter((x): x is string => typeof x === 'string').slice(0, 20)
      : [];
    const style = styleId ? STYLES.find((x) => x.id === styleId)?.prompt : undefined;
    const prompt = renovatePrompt({
      scene: validScene,
      items: safeItems,
      extra: typeof extra === 'string' ? extra.slice(0, 1000) : undefined,
      intensity: typeof intensity === 'number' ? intensity : 1,
      keep: Boolean(keep),
      style,
      masked: Boolean(mask),
    });
    const r = await generate({
      prompt,
      images,
      aspectRatio: aspect,
      imageSize: '2K',
    });
    res.json({
      id: newId('r'),
      url: toDataUrl(r.image!, r.mimeType),
      raw: Boolean(mask),
      ms: r.ms,
    });
  } catch (err) {
    sendApiError(res, err);
  }
});

/* ---------- Cutaway & Motion Edits ---------- */
app.post('/api/edit', geminiRateLimit, async (req: Request, res: Response) => {
  const { op, images, aspect, extra } = (req.body || {}) as {
    op?: string;
    images?: unknown;
    aspect?: string;
    extra?: string;
  };
  try {
    if (typeof op !== 'string' || !Object.prototype.hasOwnProperty.call(CUT_PROMPTS, op)) {
      throw Object.assign(new Error('Unknown edit operation.'), { status: 400 });
    }
    const basePrompt = CUT_PROMPTS[op as CutOp];
    const extraText = typeof extra === 'string' ? extra.trim().slice(0, 1000) : '';
    const prompt = extraText
      ? `${basePrompt}\nAlso, as directed by the user: ${extraText}`
      : basePrompt;
    if (!Array.isArray(images) || images.length === 0 || images.length > 4) {
      throw Object.assign(new Error('Invalid images payload.'), { status: 400 });
    }
    const parsedImages = images.map((im) => readInputImage(im));
    const r = await generate({
      prompt,
      images: parsedImages,
      aspectRatio: aspect,
      imageSize: '2K',
    });
    res.json({ url: toDataUrl(r.image!, r.mimeType), ms: r.ms });
  } catch (err) {
    sendApiError(res, err);
  }
});

/* ---------- Frontend Serving: Dev Vite Middleware vs Prod Static Dist ---------- */
async function startServer(): Promise<void> {
  app.get('/lab', (req: Request, res: Response, next: NextFunction) => {
    if (req.path === '/lab') {
      res.redirect(301, '/lab/');
      return;
    }
    next();
  });

  const distPath = path.resolve(process.cwd(), 'dist');
  const hasDistBuild =
    fs.existsSync(path.join(distPath, 'index.html')) &&
    fs.existsSync(path.join(distPath, 'lab', 'index.html'));

  if (!isProductionRuntime() || !hasDistBuild) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true },
      appType: 'mpa',
    });
    app.use(vite.middlewares);
  } else {
    app.get(/^\/lab\/?$/, (_req: Request, res: Response) => {
      res.sendFile('lab/index.html', { root: distPath });
    });
    app.use(express.static(distPath, { redirect: false }));
    app.get(/^\/lab\/.*/, (_req: Request, res: Response) => {
      res.sendFile('lab/index.html', { root: distPath });
    });
    app.get(/^(?!\/api|\/files).*/, (_req: Request, res: Response) => {
      res.sendFile('index.html', { root: distPath });
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `[abe] listening on http://0.0.0.0:${PORT} (${isProductionRuntime() ? 'production' : 'development'})`,
    );
  });
}

startServer().catch((err) => {
  console.error('[abe] failed to start server:', redactApiKey(err));
  process.exit(1);
});
