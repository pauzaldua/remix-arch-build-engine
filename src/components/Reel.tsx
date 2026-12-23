/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// One-click showcase reel: chains everything the app has made for a render into one MP4.
import { useState } from "react";
import { Film, Loader2 } from "lucide-react";
import { useStore, type Render, type MotionSet } from "../store";
import { aspectValue } from "../../shared/presets";
import { loadImage } from "../lib/layers";
import { MotionPlayer } from "../lib/motion";
import { encodeMp4, download } from "../lib/encode";
import { rootOf, variantsOf, motionReady, loadAssets, lookLabel } from "./MotionTab";
import { volumesOf, drawCut } from "./CutawayTab";
import { levelled } from "../lib/shapes";
import { drawReno } from "./RenovateTab";

type Ctx = CanvasRenderingContext2D;
interface Seg { key: string; label: string; dur: number; setup: (W: number, H: number) => Promise<{ frame: (t: number, ctx: Ctx) => void; dispose?: () => void }> }

const FONT = "Inter, 'Segoe UI', system-ui, sans-serif";
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const ease = (t: number) => t * t * (3 - 2 * t);

/** Image filling the frame (cover), zoomed around the centre. */
function cover(ctx: Ctx, im: CanvasImageSource & { width: number; height: number }, zoom = 1, alpha = 1) {
  const W = ctx.canvas.width, H = ctx.canvas.height, iw = (im as any).naturalWidth || im.width, ih = (im as any).naturalHeight || im.height;
  const s = Math.max(W / iw, H / ih) * zoom, w = iw * s, h = ih * s;
  ctx.save(); ctx.globalAlpha = alpha; ctx.drawImage(im, (W - w) / 2, (H - h) / 2, w, h); ctx.restore();
}
/** Image b revealed left → right over what is already drawn, with a thin white edge. */
function wipe(ctx: Ctx, b: CanvasImageSource & { width: number; height: number }, zoom: number, pos: number) {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W * pos, H); ctx.clip(); cover(ctx, b, zoom); ctx.restore();
  if (pos > 0.001 && pos < 0.999) { ctx.save(); ctx.fillStyle = "rgba(255,255,255,.95)"; ctx.fillRect(W * pos - 2, 0, 4, H); ctx.restore(); }
}
/** Whole image visible (contain) over a blurred, darkened cover of itself. */
const bgCache = new WeakMap<HTMLImageElement, HTMLCanvasElement>();
function contain(ctx: Ctx, im: HTMLImageElement, zoom = 1) {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  let bg = bgCache.get(im);
  if (!bg || bg.width !== W || bg.height !== H) { // blurred backdrop made once (canvas blur is slow per frame)
    bg = document.createElement("canvas"); bg.width = W; bg.height = H; const b = bg.getContext("2d")!;
    b.filter = "blur(28px) brightness(0.55)"; cover(b, im, 1.1); bgCache.set(im, bg);
  }
  ctx.drawImage(bg, 0, 0);
  const s = Math.min(W / im.naturalWidth, H / im.naturalHeight) * 0.92 * zoom, w = im.naturalWidth * s, h = im.naturalHeight * s;
  ctx.save(); ctx.shadowColor = "rgba(0,0,0,.45)"; ctx.shadowBlur = 40; ctx.drawImage(im, (W - w) / 2, (H - h) / 2, w, h); ctx.restore();
  return { x: (W - w) / 2, y: (H - h) / 2, w, h };
}
function caption(ctx: Ctx, text: string, a: number, sub?: string) {
  if (a <= 0) return;
  const W = ctx.canvas.width, H = ctx.canvas.height, u = Math.min(W, H) / 1080;
  ctx.save(); ctx.globalAlpha = a; ctx.font = `600 ${Math.round(30 * u)}px ${FONT}`;
  const tw = Math.max(ctx.measureText(text).width, sub ? (ctx.font = `400 ${Math.round(20 * u)}px ${FONT}`, ctx.measureText(sub).width) : 0);
  const x = 44 * u, y = H - (sub ? 128 : 104) * u, h = (sub ? 92 : 62) * u;
  ctx.fillStyle = "rgba(18,17,22,.72)"; ctx.beginPath(); (ctx as any).roundRect(x, y, tw + 48 * u, h, 18 * u); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.font = `600 ${Math.round(30 * u)}px ${FONT}`; ctx.textBaseline = "top"; ctx.fillText(text, x + 24 * u, y + 15 * u);
  if (sub) { ctx.font = `400 ${Math.round(20 * u)}px ${FONT}`; ctx.fillStyle = "rgba(255,255,255,.75)"; ctx.fillText(sub, x + 24 * u, y + 56 * u); }
  ctx.restore();
}
function title(ctx: Ctx, a: number, line1: string, line2: string) {
  if (a <= 0) return;
  const W = ctx.canvas.width, H = ctx.canvas.height, u = Math.min(W, H) / 1080;
  ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = "rgba(14,13,18,.5)"; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = "#fff";
  ctx.font = `700 ${Math.round(74 * u)}px ${FONT}`; ctx.fillText(line1, W / 2, H / 2 - 30 * u);
  ctx.font = `400 ${Math.round(30 * u)}px ${FONT}`; ctx.fillStyle = "rgba(255,255,255,.82)"; ctx.fillText(line2, W / 2, H / 2 + 42 * u);
  ctx.restore();
}
type Img = CanvasImageSource & { width: number; height: number };
interface Item { img: Img; cap: string; sub: string }
const dirOf = (url: string) => url.split("?")[0].replace(/\/[^/]+$/, "");

/** Element matte dimmed, with the elements that were used (variant's mask) at full strength. */
async function highlight(partsUrl: string, maskUrl: string) {
  const [p, m] = await Promise.all([loadImage(partsUrl), maskUrl ? loadImage(maskUrl).catch(() => null) : Promise.resolve(null)]);
  const W = p.naturalWidth, H = p.naturalHeight, c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d")!;
  x.filter = "brightness(0.28) saturate(0.6)"; x.drawImage(p, 0, 0); x.filter = "none";
  if (m) {
    const k = document.createElement("canvas"); k.width = W; k.height = H; const kx = k.getContext("2d")!; kx.drawImage(m, 0, 0, W, H);
    const d = kx.getImageData(0, 0, W, H); for (let i = 0; i < d.data.length; i += 4) { d.data[i + 3] = d.data[i]; } kx.putImageData(d, 0, 0);
    kx.globalCompositeOperation = "source-in"; kx.drawImage(p, 0, 0); x.drawImage(k, 0, 0);
  }
  return c;
}
const boxOf = (W: number, H: number, im: Img) => { const iw = (im as any).naturalWidth || im.width, ih = (im as any).naturalHeight || im.height, s = Math.min(W / iw, H / ih) * 0.92, w = iw * s, h = ih * s; return { x: (W - w) / 2, y: (H - h) / 2, w, h }; };
/** A run of aligned images, each wiping into the next (left → right), with its own caption. */
function playSeq(ctx: Ctx, seq: Item[], t: number, dur: number, fit: "cover" | "contain") {
  const W = ctx.canvas.width, H = ctx.canvas.height, n = seq.length, s = t * n, i = Math.min(n - 1, Math.floor(s)), w = i + 1 < n ? ease(clamp((s - i - 0.6) / 0.38)) : 0, z = 1.02 + 0.04 * t;
  const box = fit === "contain" ? (contain(ctx, seq[0].img as HTMLImageElement), boxOf(W, H, seq[0].img)) : { x: 0, y: 0, w: W, h: H };
  const put = (im: Img, clipW: number) => {
    ctx.save(); ctx.beginPath(); ctx.rect(box.x, box.y, clipW, box.h); ctx.clip();
    if (fit === "cover") cover(ctx, im, z); else ctx.drawImage(im, box.x, box.y, box.w, box.h);
    ctx.restore();
  };
  put(seq[i].img, box.w);
  if (w > 0) { put(seq[i + 1].img, box.w * w); if (w < 0.999) { ctx.fillStyle = "rgba(255,255,255,.95)"; ctx.fillRect(box.x + box.w * w - 2, box.y, 4, box.h); } }
  const j = w > 0.5 ? i + 1 : i;
  caption(ctx, seq[j].cap, capA(t, dur), seq[j].sub);
}
const capA = (t: number, dur: number) => clamp(Math.min((t * dur - 0.5) / 0.4, (dur - t * dur - 0.2) / 0.4));

const lightIds = (base: Render) => {
  const vs = variantsOf(base).filter((x) => !x.edit);
  const clean = (l: string) => vs.find((x) => x.lightId === l && (!x.weatherId || x.weatherId === "clear") && !x.seasonId);
  const seq = useStore.getState().motion.seq.filter((id) => vs.some((x) => x.id === id));
  if (seq.length >= 2) return vs.filter((x) => seq.includes(x.id)).map((x) => x.id);
  return [base, clean("blue"), clean("night")].filter(Boolean).map((x) => x!.id);
};
const materials = (base: Render) => variantsOf(base).filter((x) => x.edit?.includes("→")).slice(0, 4);
const renovations = () => {
  const rs = useStore.getState().renders;
  return rs.filter((x) => x.edit?.startsWith("Renovated") && x.parentId).map((x) => ({ after: x, before: rs.find((y) => y.id === x.parentId)! })).filter((x) => x.before).slice(0, 2);
};
const setOf = (p: Partial<MotionSet>): MotionSet => ({ source: "render", move: "push", amount: 1, depth: 3, duration: 6, playing: false, seq: [], ...p });

async function player3d(base: Render, set: MotionSet, looks: string[], W: number, H: number) {
  const a = await loadAssets(base, set, looks);
  const cv = document.createElement("canvas"); const p = new MotionPlayer(cv, a, set); p.size(W, H);
  return p;
}

const GSTATIC_PREFIX = "https://www.gstatic.com/aistudio/starter-apps/architectural_build_engine_ec4b86f5e5/";
const isBundledUrl = (u: string) => u.startsWith("/files/") || u.startsWith(GSTATIC_PREFIX);

export function reelSegments(base: Render): Seg[] {
  const segs: Seg[] = [];
  const dir = isBundledUrl(base.url) ? base.url.split("?")[0].replace(/\/[^/]+$/, "") : "";
  const vols = volumesOf(base);
  const name = "Architectural Build Engine";
  if (vols.length && dir) segs.push({ key: "intro", label: "Gray box → IDs → render", dur: 7, setup: async () => {
    const [g, id, r] = await Promise.all([loadImage(`${dir}/gray.png`).catch(() => null), loadImage(`${dir}/id.png`).catch(() => null), loadImage(base.url)]);
    const gImg = g ?? r;
    return { frame: (t, ctx) => {
      const z = 1 + 0.05 * t, w = id ? ease(clamp((t - 0.3) / 0.14)) : 0, x = ease(clamp((t - 0.6) / 0.16));
      cover(ctx, gImg, z);
      if (id && w > 0) wipe(ctx, id, z, w);
      if (x > 0) cover(ctx, r, z, x);
      title(ctx, clamp(1 - (t - 0.17) / 0.08), name, "built on Nano Banana 3");
      const a = clamp(Math.min((t - 0.22) / 0.05, (1 - t) / 0.05));
      if (x > 0.5) caption(ctx, "→ photoreal render", a, "same camera, same geometry, pixel-aligned");
      else if (w > 0.5) caption(ctx, "Object-ID pass", a, "sent with the boxes: one flat colour per volume locks each silhouette");
      else caption(ctx, "Gray-box massing", a, "simple boxes on a grid, a camera and a prompt");
    } };
  } });
  const idUrl = base.parts ?? base.analysis?.seg, depUrl = base.motion?.depth ?? base.analysis?.depth;
  if (idUrl || depUrl) segs.push({ key: "passes", label: "AI passes: IDs + depth", dur: 8, setup: async () => {
    const r = await loadImage(base.url), ids = idUrl ? await loadImage(idUrl) : null, dep = depUrl ? await loadImage(depUrl) : null;
    const seq: [CanvasImageSource & { width: number; height: number }, string, string][] = [[r, "Nano Banana 3 reads its own render", "and returns render passes that line up with it"]];
    if (ids) seq.push([ids, base.parts ? "Element ID pass" : "Object ID pass", base.parts ? "walls · glass · frames · balconies · roof · ground floor · trims · paving" : "one flat colour per object, like a cryptomatte"]);
    if (dep) seq.push([dep, "Depth pass", "white = near, black = far: used for the camera moves and depth slices"]);
    seq.push([r, "Back to the render", "every pass is pixel-aligned with it"]);
    const n = seq.length - 1;
    return { frame: (t, ctx) => {
      const z = 1.02 + 0.03 * t, s = t * n, i = Math.min(n - 1, Math.floor(s)), w = ease(clamp((s - i - 0.55) / 0.4));
      cover(ctx, seq[i][0], z); if (w > 0) wipe(ctx, seq[i + 1][0], z, w);
      const j = w > 0.5 ? i + 1 : i;
      caption(ctx, seq[j][1], capA(t, 8) * (j === n && t < 0.97 ? 1 : 1), seq[j][2]);
    } };
  } });
  const bv = vols.find((v) => base.cuts?.[v.id]?.stages?.plot);
  if (bv && motionReady(base, "build")) segs.push({ key: "build", label: "Construction timeline", dur: 9, setup: async (W, H) => {
    const p = await player3d(base, setOf({ source: "build", move: "rise" }), [base.id], W, H);
    return { frame: (t, ctx) => { p.frame(Math.min(1, t * 1.05)); ctx.drawImage(p.canvas, 0, 0); caption(ctx, "Construction timeline", capA(t, 9), "empty plot → foundations → frame → facade, background locked"); caption(ctx, "…then open it up", clamp((t - 0.92) / 0.04), "same building, cut floor by floor"); }, dispose: () => p.dispose() };
  } });
  if (vols.length && motionReady(base, "render")) segs.push({ key: "orbit", label: "Orbit", dur: 5, setup: async (W, H) => {
    const p = await player3d(base, setOf({ move: "orbit", amount: 1.2 }), [base.id], W, H);
    return { frame: (t, ctx) => { p.frame(t * 0.5); ctx.drawImage(p.canvas, 0, 0); caption(ctx, "2.5D camera move", capA(t, 5), "massing depth + AI depth, scene rebuilt behind the building"); }, dispose: () => p.dispose() };
  } });
  const li = lightIds(base);
  if (vols.length && li.length >= 2 && motionReady(base, "render", li)) segs.push({ key: "light", label: "Day → night", dur: 9, setup: async (W, H) => {
    const p = await player3d(base, setOf({ move: "push", amount: 1.1 }), li, W, H);
    const names = li.map((id) => lookLabel(useStore.getState().renders.find((x) => x.id === id)!)).join(" → ");
    return { frame: (t, ctx) => { p.frame(t); ctx.drawImage(p.canvas, 0, 0); caption(ctx, "Time of day", capA(t, 9), names); }, dispose: () => p.dispose() };
  } });
  const mats = materials(base);
  if (mats.length) { const items = 1 + 2 * mats.length, dur = 2.3 * items; segs.push({ key: "materials", label: `Element IDs → material swaps (${mats.length})`, dur, setup: async () => {
    const seq: Item[] = [{ img: await loadImage(base.url), cap: "Material swap", sub: "original render" }];
    for (const m of mats) {
      const [what, mat] = m.edit!.split("→").map((x) => x.trim());
      seq.push({ img: await highlight(m.parts ?? base.parts!, isBundledUrl(m.url) ? `${dirOf(m.url)}/mask.png` : ""), cap: "Element ID pass", sub: `${what.toLowerCase()} selected — only these pixels may change` });
      seq.push({ img: await loadImage(m.url), cap: "Material swap", sub: `${what.toLowerCase()} → ${mat.toLowerCase()}` });
    }
    return { frame: (t, ctx) => playSeq(ctx, seq, t, dur, "cover") };
  } }); }
  const cv = vols.find((v) => base.cuts?.[v.id]?.plate && Object.keys(base.cuts[v.id].floors).length >= 2);
  if (cv) { const hasDoll = !!base.cuts![cv.id].dollhouse, dur = hasDoll ? 8 : 5; segs.push({ key: "cutaway", label: hasDoll ? "Dollhouse + floor lift" : "Floor lift", dur, setup: async () => {
    // dollhouse first, then the floors come off one by one down to the ground floor — the construction picks up from there
    const levels: HTMLCanvasElement[] = [];
    for (let l = levelled(cv).floors; l >= 1; l--) { const c = document.createElement("canvas"); await drawCut(c.getContext("2d")!, base, cv, "lift", l); levels.push(c); }
    let doll: HTMLCanvasElement | null = null;
    if (hasDoll) { doll = document.createElement("canvas"); await drawCut(doll.getContext("2d")!, base, cv, "dollhouse", 99); }
    const ls = hasDoll ? 3.6 / 8 : 0; // lift starts here
    return { frame: (t, ctx) => {
      const z = 1.03 + 0.04 * t;
      if (t < ls) {
        const u = t / ls, d = ease(clamp(u / 0.2)) * (1 - ease(clamp((u - 0.8) / 0.2)));
        cover(ctx, levels[0], z); cover(ctx, doll!, z, d);
        caption(ctx, "Dollhouse", clamp(Math.min((t - 0.02) / 0.04, (ls - 0.03 - t) / 0.04)), "camera-facing walls cut away, every floor furnished");
      } else {
        const u = clamp((t - ls) / (1 - ls) * 1.12), n = levels.length, pos = u * (n - 1), i = Math.min(n - 1, Math.floor(pos)), f = pos - i;
        cover(ctx, levels[i], z); if (i + 1 < n) cover(ctx, levels[i + 1], z, f);
        caption(ctx, "Floor-by-floor cutaway", clamp(Math.min((t - ls - 0.02) / 0.04, (1 - t) / 0.04)), "one background plate, only the building changes");
      }
    } };
  } }); }
  for (const rv of renovations()) {
    const pm = useStore.getState().renders.filter((x) => x.parentId === rv.before.id && x.edit?.includes("→")).slice(0, 2);
    const looks = [rv.before.id, ...pm.map((x) => x.id), rv.after.id];
    const tl = !!rv.after.renoTl; // a renovation timeline replaces the camera move: as is → works → halfway → finished
    const moving = !tl && !volumesOf(rv.before).length && motionReady(rv.before, "render", looks);
    // IDs first (2D wipes), then either a 2.5D move fading through the edits, or plain wipes if the move isn't prepared
    const items = 1 + (rv.before.parts ? 1 : 0) + pm.length + (moving ? 1 : pm.length + 1) + (tl ? 2 : 0), dur = 2.3 * items;
    segs.push({ key: `reno_${rv.after.id}`, label: `Photo: IDs → ${pm.length ? "material → " : ""}renovation`, dur, setup: async () => {
      const seq: Item[] = [{ img: await loadImage(rv.before.url), cap: rv.before.photo ? "A real street photo" : "Before", sub: "no model, no massing: just the image" }];
      if (rv.before.parts) seq.push({ img: await loadImage(rv.before.parts), cap: "Element ID pass", sub: "walls · glass · frames · balconies · roof · ground floor · trims · paving" });
      for (const m of pm) {
        const [what, mat] = m.edit!.split("→").map((x) => x.trim());
        seq.push({ img: await highlight(rv.before.parts!, isBundledUrl(m.url) ? `${dirOf(m.url)}/mask.png` : ""), cap: "Element ID pass", sub: `${what.toLowerCase()} selected` });
        if (!moving) seq.push({ img: await loadImage(m.url), cap: "Material swap", sub: `${what.toLowerCase()} → ${mat.toLowerCase()}` });
      }
      if (tl) for (const [k, cap, sub] of [[1, "Works start", "scaffolding · stripping out · materials on site"], [2, "Halfway", "half finished, half under works"]] as const) {
        const c = document.createElement("canvas"); await drawReno(c.getContext("2d")!, rv.after, k); seq.push({ img: c, cap, sub });
      }
      if (!moving) seq.push({ img: await loadImage(rv.after.url), cap: "Renovation", sub: rv.after.edit!.replace("Renovated: ", "").toLowerCase() });
      if (moving) seq.push(seq[0]); // wipe back to the photo, the move starts from it
      return { frame: (t, ctx) => playSeq(ctx, seq, t, dur, "contain") };
    } });
    if (moving) segs.push({ key: `reno_${rv.after.id}_move`, label: "Photo: 2.5D move through the edits", dur: 4 * looks.length, setup: async (W, H) => {
      const pr = rv.before, im = await loadImage(pr.url), box = boxOf(W, H, im);
      const bw = Math.round(box.w / 2) * 2, bh = Math.round(box.h / 2) * 2;
      const p = await player3d(pr, setOf({ move: "rise", amount: 1.2 }), looks, bw, bh);
      const caps = looks.map((id, i) => {
        const x = useStore.getState().renders.find((y) => y.id === id)!;
        if (i === 0) return ["A real street photo", "camera move from one photo: element cut-out + depth"];
        if (x.edit?.startsWith("Renovated")) return ["Renovation", x.edit.replace("Renovated: ", "").toLowerCase()];
        const [what, mat] = x.edit!.split("→").map((y) => y.trim()); return ["Material swap", `${what.toLowerCase()} → ${mat.toLowerCase()}`];
      });
      const dur = 4 * looks.length;
      return { frame: (t, ctx) => {
        contain(ctx, im as HTMLImageElement); p.frame(t);
        ctx.save(); ctx.fillStyle = "#101014"; ctx.fillRect(box.x, box.y, box.w, box.h); ctx.drawImage(p.canvas, box.x, box.y, box.w, box.h); ctx.restore();
        const u = clamp((t - 0.1) / 0.8) * (looks.length - 1), j = Math.round(u);
        caption(ctx, caps[j][0], capA(t, dur), caps[j][1]);
      }, dispose: () => p.dispose() };
    } });
  }
  segs.push({ key: "outro", label: "End card", dur: 3, setup: async () => {
    const r = await loadImage(base.url);
    return { frame: (t, ctx) => { cover(ctx, r, 1.08 - 0.03 * t); title(ctx, ease(clamp(t / 0.3)), name, "Nano Banana 3 · gray box → photoreal → animated"); } };
  } });
  // dollhouse → floor lift (down to the ground floor) → construction (from the empty plot) read as one story
  const ORDER = ["intro", "passes", "orbit", "light", "cutaway", "build", "materials", "reno", "outro"];
  return segs.sort((a, b) => ORDER.indexOf(a.key.split("_")[0]) - ORDER.indexOf(b.key.split("_")[0]));
}

export async function makeReel(base: Render, keys: string[], long: number, onProgress: (p: number, label: string) => void) {
  const segs = reelSegments(base).filter((s) => keys.includes(s.key));
  const a = aspectValue(base.aspect), fps = 30, XF = 0.6;
  const W = Math.round((a >= 1 ? long : long * a) / 2) * 2, H = Math.round((a >= 1 ? long / a : long) / 2) * 2;
  const out = document.createElement("canvas"); out.width = W; out.height = H; const ctx = out.getContext("2d")!;
  const prev = document.createElement("canvas"); prev.width = W; prev.height = H; const pctx = prev.getContext("2d")!;
  const tmp = document.createElement("canvas"); tmp.width = W; tmp.height = H; const tctx = tmp.getContext("2d")!;
  const ready: Awaited<ReturnType<Seg["setup"]>>[] = [];
  for (const s of segs) { onProgress(0, `Preparing ${s.label.toLowerCase()}…`); ready.push(await s.setup(W, H)); }
  const frames = segs.map((s) => Math.round(s.dur * fps)), total = frames.reduce((x, y) => x + y, 0);
  const starts = frames.map((_, i) => frames.slice(0, i).reduce((x, y) => x + y, 0));
  let seg = -1;
  const blob = await encodeMp4(out, total, fps, (k) => {
    let i = starts.findIndex((st, j) => k >= st && k < st + frames[j]);
    if (i !== seg) { if (seg >= 0) pctx.drawImage(out, 0, 0); seg = i; }
    const lt = (k - starts[i]) / frames[i];
    ctx.save(); ctx.fillStyle = "#101014"; ctx.fillRect(0, 0, W, H); ctx.restore();
    ready[i].frame(lt, ctx);
    const xf = (k - starts[i]) / (XF * fps);
    if (i > 0 && xf < 1) { tctx.drawImage(out, 0, 0); ctx.drawImage(prev, 0, 0); ctx.save(); ctx.globalAlpha = ease(xf); ctx.drawImage(tmp, 0, 0); ctx.restore(); }
    if (k > total - fps * 0.6) { ctx.save(); ctx.globalAlpha = clamp((k - (total - fps * 0.6)) / (fps * 0.6)); ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  }, (p) => onProgress(p, `Rendering ${Math.round(p * 100)}%`));
  ready.forEach((r) => r.dispose?.());
  return blob;
}

export function ReelSection({ viewing }: { viewing: Render }) {
  const s = useStore(); const base = rootOf(viewing);
  const segs = reelSegments(base);
  const [off, setOff] = useState<string[]>([]); const [long, setLong] = useState(1920);
  const [prog, setProg] = useState<string | null>(null);
  const on = segs.filter((x) => !off.includes(x.key));
  const dur = on.reduce((a, x) => a + x.dur, 0);
  return (
    <section>
      <div className="shead"><h3>Showcase reel</h3><span className="mono">{Math.round(dur)} s</span></div>
      <p className="hint" style={{ margin: 0 }}>Everything made for this render, chained into one MP4 with captions. Parts that aren't ready yet (prepare them above / in Cutaway) are left out.</p>
      <div className="reelsegs">
        {segs.map((x) => (
          <label key={x.key} className="toggle"><input type="checkbox" checked={!off.includes(x.key)} onChange={() => setOff(off.includes(x.key) ? off.filter((k) => k !== x.key) : [...off, x.key])} /><span />{x.label}<em className="mono">{x.dur.toFixed(0)}s</em></label>
        ))}
      </div>
      <div className="seg">
        <button className={long === 1920 ? "on" : ""} onClick={() => setLong(1920)}>1920 px</button>
        <button className={long === 1280 ? "on" : ""} onClick={() => setLong(1280)}>1280 px</button>
      </div>
      <button className="pill wide dark" disabled={!!prog || on.length < 2} onClick={async () => {
        try { setProg("Starting…"); const b = await makeReel(base, on.map((x) => x.key), long, (_, l) => setProg(l)); download(b, `abe_reel_${base.id}.mp4`); }
        catch (e: any) { s.set({ error: String(e.message || e) }); } finally { setProg(null); }
      }}>{prog ? <><Loader2 size={15} className="spin" /> {prog}</> : <><Film size={15} /> Make reel</>}</button>
    </section>
  );
}
