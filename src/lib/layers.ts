/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Client side of the layer system: decode the AI ID matte + depth, build selections, composite the layer stack.
import { SEG_PALETTE } from "../../shared/presets";
import type { Render, Pick, Layer } from "../store";

export const ANALYSIS_W = 1024;
export interface Analysis { w: number; h: number; ids: Uint8Array; depth: Uint8Array; counts: number[] }

const imgCache = new Map<string, Promise<HTMLImageElement>>();
export function loadImage(url: string) {
  if (!imgCache.has(url)) imgCache.set(url, new Promise((ok, bad) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = bad; i.src = url; }));
  return imgCache.get(url)!;
}

function pixels(img: HTMLImageElement, w: number, h: number, smooth: boolean) {
  const c = new OffscreenCanvas(w, h); const x = c.getContext("2d")!; x.imageSmoothingEnabled = smooth;
  x.drawImage(img, 0, 0, w, h); return x.getImageData(0, 0, w, h).data;
}

const anaCache = new Map<string, Promise<Analysis>>();
export function loadAnalysis(r: Render, aspect: number): Promise<Analysis> | null {
  if (!r.analysis) return null;
  const key = r.analysis.seg + r.analysis.depth;
  if (!anaCache.has(key)) anaCache.set(key, (async () => {
    const w = ANALYSIS_W, h = Math.round(ANALYSIS_W / aspect);
    const [seg, dep] = await Promise.all([loadImage(r.analysis!.seg), loadImage(r.analysis!.depth)]);
    const s = pixels(seg, w, h, false), d = pixels(dep, w, h, true);
    const ids = new Uint8Array(w * h), depth = new Uint8Array(w * h), counts = new Array(SEG_PALETTE.length).fill(0);
    for (let i = 0; i < w * h; i++) {
      const R = s[i * 4], G = s[i * 4 + 1], B = s[i * 4 + 2];
      let best = 0, bd = 1e9;
      for (let k = 0; k < SEG_PALETTE.length; k++) {
        const p = SEG_PALETTE[k]; const dd = (R - p[0]) ** 2 + (G - p[1]) ** 2 + (B - p[2]) ** 2;
        if (dd < bd) { bd = dd; best = k; }
      }
      ids[i] = best; counts[best]++; depth[i] = Math.round((d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 3);
    }
    return { w, h, ids, depth, counts: counts.map((c) => c / (w * h)) };
  })());
  return anaCache.get(key)!;
}

export function selectionMask(a: Analysis, p: Pick) {
  const m = new Uint8Array(a.w * a.h); const set = new Set(p.ids);
  const lo = p.depth[0] * 255, hi = p.depth[1] * 255;
  const anyId = set.size > 0;
  if (!anyId && !p.useDepth) return m;
  for (let i = 0; i < m.length; i++) {
    if (anyId && !set.has(a.ids[i])) continue;
    if (p.useDepth && (a.depth[i] < lo || a.depth[i] > hi)) continue;
    m[i] = 1;
  }
  return m;
}

/** Separable square max/min filter (dilate when max=true). */
export function morph(m: Uint8Array, w: number, h: number, r: number, max: boolean) {
  const t = new Uint8Array(m.length), o = new Uint8Array(m.length), hit = max ? 1 : 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = max ? 0 : 1;
    for (let k = -r; k <= r && v !== hit; k++) { const xx = x + k; if (xx >= 0 && xx < w && m[y * w + xx] === hit) v = hit; }
    t[y * w + x] = v;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = max ? 0 : 1;
    for (let k = -r; k <= r && v !== hit; k++) { const yy = y + k; if (yy >= 0 && yy < h && t[yy * w + x] === hit) v = hit; }
    o[y * w + x] = v;
  }
  return o;
}

export const coverage = (m: Uint8Array) => { let n = 0; for (let i = 0; i < m.length; i++) n += m[i]; return n / m.length; };

/** Mask sent to the model: closed (fills holes left by trees/people in front) and slightly grown. */
export function maskForModel(m: Uint8Array, w: number, h: number) {
  const closed = morph(morph(m, w, h, 10, true), w, h, 10, false);
  const grown = morph(closed, w, h, 2, true);
  const c = new OffscreenCanvas(w, h), x = c.getContext("2d")!, d = x.createImageData(w, h);
  for (let i = 0; i < grown.length; i++) { const v = grown[i] ? 255 : 0; d.data.set([v, v, v, 255], i * 4); }
  x.putImageData(d, 0, 0);
  return c.convertToBlob({ type: "image/png" }).then((b) => new Promise<string>((ok) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.readAsDataURL(b); }));
}

/** Coloured, semi-transparent canvas of a selection (for the pick preview). */
export function tintCanvas(m: Uint8Array, w: number, h: number, rgb = [255, 106, 19], a = 150) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d")!, d = x.createImageData(w, h);
  for (let i = 0; i < m.length; i++) if (m[i]) d.data.set([rgb[0], rgb[1], rgb[2], a], i * 4);
  x.putImageData(d, 0, 0); return c;
}

/** Draw `img` only where `maskImg` (white) is, with a soft edge. */
export function masked(img: CanvasImageSource, maskImg: HTMLImageElement, W: number, H: number, feather: number, grow = 0) {
  const c = new OffscreenCanvas(W, H), x = c.getContext("2d")!;
  // mask white -> alpha via luminance: draw mask, convert to alpha
  x.filter = `blur(${feather}px)`; x.drawImage(maskImg, 0, 0, W, H); x.filter = "none";
  const d = x.getImageData(0, 0, W, H);
  for (let i = 0; i < d.data.length; i += 4) { const v = Math.min(255, d.data[i] * (1 + grow)); d.data[i + 3] = v; }
  x.putImageData(d, 0, 0);
  x.globalCompositeOperation = "source-in"; x.drawImage(img, 0, 0, W, H);
  return c;
}

/** Composite: base render, then clean plates (only inside their masks), then elements (alpha). */
export async function compositeStack(ctx: CanvasRenderingContext2D, base: string, layers: Layer[], solo: string | null, lift = 0) {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const vis = layers.filter((l) => (solo ? l.id === solo : l.visible));
  const imgs = await Promise.all([loadImage(base), ...vis.flatMap((l) => [loadImage(l.url), loadImage(l.mask)])]);
  ctx.clearRect(0, 0, W, H);
  if (!solo) ctx.drawImage(imgs[0], 0, 0, W, H);
  const f = Math.max(2, W / 400);
  for (const kind of ["plate", "element"] as const) {
    vis.forEach((l, i) => {
      if (l.kind !== kind) return;
      const im = imgs[1 + i * 2], mk = imgs[2 + i * 2];
      if (kind === "plate") ctx.drawImage(masked(im, mk, W, H, f, 0.6), 0, 0);
      else {
        const src: CanvasImageSource = l.hasAlpha ? im : masked(im, mk, W, H, 1, 0);
        const dy = -lift * H * 0.35;
        if (lift > 0.01) { // soft contact shadow left on the ground while the element floats up
          ctx.save(); ctx.globalAlpha = 0.35 * Math.min(1, lift * 3); ctx.filter = `blur(${8 + lift * 30}px) brightness(0)`;
          ctx.drawImage(src, 0, H * 0.02, W, H); ctx.restore();
        }
        ctx.drawImage(src, 0, dy, W, H);
      }
    });
  }
}
