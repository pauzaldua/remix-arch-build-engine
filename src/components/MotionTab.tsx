/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from "react";
import { ReelSection } from "./Reel";
import { Clapperboard, Loader2, Play, Pause, Download } from "lucide-react";
import { useStore, type Render, type Volume, type MotionSet } from "../store";
import { aspectValue, LIGHTS, WEATHERS, SEASONS } from "../../shared/presets";
import { loadParts } from "./RenovateTab";
import { morph } from "../lib/layers";
import { baseSize, maskCanvas, tintThrough, toJpeg, newCanvas } from "../lib/cut";
import { loadImage } from "../lib/layers";
import { masksFor, volumesOf, post, GROW, STAGES, frameKeep, stageRegion } from "./CutawayTab";
import { isPlain, fits, type Cond } from "../lib/looks";
import { GW, MOVES, MotionPlayer, depthGrid, maskGrid, calibrate, nearDilate, blurGrid, massingDisparity, massingDepth, cutout, growMask, union, type MotionAssets } from "../lib/motion";
import { jobFetch } from "../lib/jobs";

const job = (key: string, v: "run" | "err" | null) => useStore.setState((s) => { const j = { ...s.jobs }; if (v) j[key] = v; else delete j[key]; return { jobs: j }; });
function saveMotion(rid: string, patch: Partial<NonNullable<Render["motion"]>>) {
  useStore.setState((s) => ({ renders: s.renders.map((r) => r.id !== rid ? r : { ...r, motion: { ...(r.motion ?? {}), ...patch } }) }));
}
const cur = (rid: string) => useStore.getState().renders.find((x) => x.id === rid)!;
const buildVol = (r: Render) => { const s = useStore.getState(); const vs = volumesOf(r); return vs.find((v) => v.id === s.cut.volumeId && r.cuts?.[v.id]?.stages?.plot) ?? vs.find((v) => r.cuts?.[v.id]?.stages?.plot) ?? null; };

/** Mean abs difference (0..255) between two images outside a mask, at low res: catches reframed / drifted results. */
async function driftOutside(aUrl: string, b: CanvasImageSource, m: Uint8Array, mw: number, mh: number) {
  const w = 128, h = Math.round(128 * mh / mw), px = (src: CanvasImageSource) => { const c = newCanvas(w, h), x = c.getContext("2d")!; x.drawImage(src, 0, 0, w, h); return x.getImageData(0, 0, w, h).data; };
  const A = px(await loadImage(aUrl)), B = px(b); let n = 0, d = 0;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    if (m[Math.floor(j / h * mh) * mw + Math.floor(i / w * mw)]) continue; const k = (j * w + i) * 4;
    d += (Math.abs(A[k] - B[k]) + Math.abs(A[k + 1] - B[k + 1]) + Math.abs(A[k + 2] - B[k + 2])) / 3; n++;
  }
  return n ? d / n : 0;
}
/** "behind" plate with up to 3 tries until it lines up with its source outside the building. */
async function behindPlate(ids: any, tag: string, src: CanvasImageSource, m: Uint8Array, w: number, h: number, W: number, H: number) {
  const c = newCanvas(W, H), x = c.getContext("2d")!; x.drawImage(src, 0, 0, W, H);
  tintThrough(x, maskCanvas(m, w, h, W, H, GROW), "#ff00ff", 1);
  const grown = growMask(m, w, h, 40); let best = { url: "", d: 1e9 };
  for (let k = 0; k < 3; k++) {
    const url = await post({ ...ids, op: "behind", tag: k ? `${tag}_try${k + 1}` : tag, images: [toJpeg(c)] });
    const d = await driftOutside(url, src, grown, w, h); console.log(`[motion] ${tag} try ${k + 1}: drift ${d.toFixed(1)}`);
    if (d < best.d) best = { url, d };
    if (d < 14) break;
  }
  return best.url;
}

/** Relit variants share the parent's camera and massing: motion data lives on the root render. */
export const rootOf = (r: Render): Render => { const p = r.parentId && useStore.getState().renders.find((x) => x.id === r.parentId); return p ? rootOf(p) : r; };
export const variantsOf = (base: Render) => {
  const all = [base, ...useStore.getState().renders.filter((x) => x.id !== base.id && x.parentId && rootOf(x).id === base.id)];
  const li = (x: Render) => LIGHTS.findIndex((l) => l.id === x.lightId);
  return all.sort((a, b) => li(a) - li(b) || a.created - b.created);
};
export const lookLabel = (x: Render) => x.edit && x.parentId ? x.edit : [LIGHTS.find((l) => l.id === x.lightId)?.name, WEATHERS.find((w) => w.id === x.weatherId && w.id !== "clear")?.name, SEASONS.find((w) => w.id === x.seasonId)?.name].filter(Boolean).join(" · ");
/** Which renders play: a light sequence (≥2) or just the one being viewed. */
export function looksFor(viewing: Render, set: MotionSet) {
  const base = rootOf(viewing);
  if (set.source !== "render") return [base.id];
  const ok = variantsOf(base).map((x) => x.id).filter((id) => set.seq.includes(id));
  return ok.length >= 2 ? ok : [viewing.id];
}
const plateOf = (base: Render, id: string) => id === base.id ? base.motion?.behind : base.motion?.plates?.[id];

/** Building region of a render (massing) or of a photo look (element matte: everything that's building, not paving). */
async function regionFor(base: Render, lookId: string = base.id): Promise<{ m: Uint8Array; w: number; h: number }> {
  if (volumesOf(base).length) return allMask(base);
  const look = cur(lookId), url = look.parts ?? base.parts!;
  const p = await loadParts(url, aspectValue(base.aspect)); const m = new Uint8Array(p.w * p.h);
  for (let i = 0; i < m.length; i++) if (p.ids[i] < 7) m[i] = 1;
  return { m: morph(morph(m, p.w, p.h, 3, true), p.w, p.h, 3, false), w: p.w, h: p.h }; // close small holes (railings, wires)
}
/** Photo looks that change the building's outline (renovations) need their own element matte + depth. */
const ownGeo = (base: Render, id: string) => !volumesOf(base).length && id !== base.id && cur(id).parts !== base.parts;

const allMask = (r: Render) => {
  const vols = volumesOf(r); const { w, h } = masksFor(r, vols[0].id, null); let m = masksFor(r, vols[0].id, null).region;
  for (const v of vols.slice(1)) m = union(m, masksFor(r, v.id, null).region); return { m, w, h };
};

/** Everything a move needs: depth of the render, and a back plate (+ its depth) with the building removed. */
export async function prepareMotion(r: Render, source: "render" | "build", looks: string[] = [r.id]) {
  const s = useStore.getState(); const ids = { projectId: s.projectId, renderId: r.id, aspect: r.aspect };
  const { im, W, H } = await baseSize(r.url);
  const run = async (key: string, fn: () => Promise<void>) => { job(`motion:${key}`, "run"); try { await fn(); job(`motion:${key}`, null); } catch (e: any) { job(`motion:${key}`, "err"); useStore.getState().set({ error: String(e.message || e) }); } };
  const tasks: Promise<void>[] = [];
  const photo = !volumesOf(r).length;
  const partsOf = async (id: string) => { const j = await jobFetch("/api/parts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ projectId: s.projectId, renderId: id, image: cur(id).url, aspect: r.aspect }) }).then((x) => x.json()); if (!j.url) throw new Error(j.error || "parts failed"); useStore.getState().updateRender(id, { parts: j.url }); };
  if (photo && !r.parts) await run("parts", () => partsOf(r.id));
  if (photo && !cur(r.id).parts) return;
  if (!r.motion?.depth && !r.analysis?.depth) tasks.push(run("depth", async () => {
    const c = newCanvas(W, H); c.getContext("2d")!.drawImage(im, 0, 0, W, H);
    saveMotion(r.id, { depth: await post({ ...ids, op: "depth", tag: "motion_depth", images: [toJpeg(c)] }) });
  }));
  if (source === "render") tasks.push(run("behind", async () => {
    if (!cur(r.id).motion?.behind) {
      const { m, w, h } = await regionFor(r);
      saveMotion(r.id, { behind: await behindPlate(ids, "motion_behind", im, m, w, h, W, H) });
    }
    const b = cur(r.id).motion!.behind!;
    if (!cur(r.id).motion?.behindDepth) {
      const bi = await loadImage(b); const c = newCanvas(W, H); c.getContext("2d")!.drawImage(bi, 0, 0, W, H);
      saveMotion(r.id, { behindDepth: await post({ ...ids, op: "depth", tag: "motion_behind_depth", images: [toJpeg(c)] }) });
    }
  }));
  if (source === "render") for (const id of looks.filter((x) => x !== r.id && (!plateOf(r, x) || (ownGeo(r, x) && !r.motion?.depths?.[x])))) tasks.push(run(`plate_${id}`, async () => {
    // each light keeps its own scene behind the building, made from that variant so its light matches
    if (ownGeo(r, id)) { // a renovation can add a storey: find its own elements + depth first
      if (!cur(id).parts) await partsOf(id);
      if (!cur(r.id).motion?.depths?.[id]) {
        const di = await loadImage(cur(id).url); const c = newCanvas(W, H); c.getContext("2d")!.drawImage(di, 0, 0, W, H);
        saveMotion(r.id, { depths: { ...(cur(r.id).motion?.depths ?? {}), [id]: await post({ ...ids, op: "depth", tag: `motion_depth_${id}`, images: [toJpeg(c)] }) } });
      }
    }
    const vr = cur(id), vi = await loadImage(vr.url);
    const { m, w, h } = await regionFor(r, id);
    const url = await behindPlate(ids, `motion_behind_${id}`, vi, m, w, h, W, H);
    saveMotion(r.id, { plates: { ...(cur(r.id).motion?.plates ?? {}), [id]: url } });
  }));
  if (source === "build") { const v = buildVol(r); const plot = v && r.cuts?.[v.id]?.stages?.plot; if (plot && !r.motion?.plotDepth) tasks.push(run("plotdepth", async () => {
    const pi = await loadImage(plot); const c = newCanvas(W, H); c.getContext("2d")!.drawImage(pi, 0, 0, W, H);
    saveMotion(r.id, { plotDepth: await post({ ...ids, op: "depth", tag: `${v!.id}_build_plot_depth`, images: [toJpeg(c)] }) });
  })); }
  await Promise.all(tasks);
}

export function motionReady(r: Render, source: "render" | "build", looks: string[] = [r.id]) {
  const d = r.motion?.depth ?? r.analysis?.depth; if (!d) return false;
  if (!volumesOf(r).length && !r.parts) return false;
  if (source === "render") return !!(r.motion?.behind && r.motion?.behindDepth && looks.every((id) => plateOf(r, id) && (!ownGeo(r, id) || (cur(id).parts && r.motion?.depths?.[id]))));
  const v = buildVol(r); return !!(v && r.cuts?.[v.id]?.stages?.plot && r.motion?.plotDepth);
}

export async function loadAssets(r: Render, set: MotionSet, looks: string[] = [r.id]): Promise<MotionAssets> {
  const aspect = aspectValue(r.aspect), gw = GW, gh = Math.round(GW / aspect);
  const { im, W, H } = await baseSize(r.url);
  const vols = volumesOf(r); const v: Volume | null = set.source === "build" ? buildVol(r) : null;
  if (!vols.length) return photoAssets(r, set, looks, im, W, H, aspect, gw, gh);
  const full = (id: string) => masksFor(r, id, null);
  const { w, h } = full(vols[0].id);
  let region = v ? full(v.id).region : full(vols[0].id).region;
  if (!v) for (const x of vols.slice(1)) region = union(region, full(x.id).region);
  const raw = await depthGrid((r.motion?.depth ?? r.analysis?.depth)!, gw, gh);
  const inG = maskGrid(growMask(region, w, h, 6), w, h, gw, gh);
  const outG = maskGrid(growMask(region, w, h, 28), w, h, gw, gh).map((x) => 1 - x) as Uint8Array;
  // front depth from the actual massing (straight walls, exact corners), scaled to the AI depth; AI depth as fallback
  const geo = massingDisparity(r, vols, gw, gh);
  const fdep = massingDepth(geo, raw, inG, gw, gh) ?? blurGrid(nearDilate(raw, inG, gw, gh, 2), gw, gh, 3);
  let n = 0, sum = 0; for (let i = 0; i < inG.length; i++) if (inG[i]) { n++; sum += fdep[i]; }
  const dMean = n ? sum / n : 0.5;
  const zOf = (d: number) => 1 / (d + (1 - d) / set.depth);
  const backUrl = v ? r.cuts![v.id].stages!.plot : r.motion!.behind!;
  const backDepUrl = v ? r.motion!.plotDepth! : r.motion!.behindDepth!;
  const bdep = calibrate(await depthGrid(backDepUrl, gw, gh), raw, outG);
  if (v) { // construction: the other volumes stay in the back layer — give them massing depth too
    const others = vols.filter((x) => x.id !== v.id);
    if (others.length) {
      let om = full(others[0].id).region; for (const x of others.slice(1)) om = union(om, full(x.id).region);
      const oG = maskGrid(growMask(om, w, h, 6), w, h, gw, gh), od = massingDepth(geo, raw, oG, gw, gh);
      if (od) for (let i = 0; i < oG.length; i++) if (oG[i]) bdep[i] = od[i];
    }
  }
  const frames: HTMLCanvasElement[] = [], backs: CanvasImageSource[] = [];
  if (!v) for (const id of looks) {
    backs.push(await loadImage(plateOf(r, id)!));
    frames.push(cutout(await loadImage(cur(id).url), maskCanvas(region, w, h, W, H, 2, 2), W, H));
  }
  else {
    const st = r.cuts![v.id].stages!;
    for (const k of ["dig", "f1", "f2", "f3", "facade"]) {
      if (k === "f2" && frameKeep(v, "f2") === frameKeep(v, "f1")) continue;
      if (!st[k]) continue;
      const m = stageRegion(r, v, k);
      frames.push(cutout(await loadImage(st[k]), maskCanvas(m.region, m.w, m.h, W, H, k === "facade" ? GROW : 6, 3), W, H));
    }
    frames.push(cutout(im, maskCanvas(region, w, h, W, H, 3, 2), W, H));
    backs.push(await loadImage(backUrl));
  }
  const mode = v ? "stages" : looks.length > 1 ? "looks" : "loop";
  return { aspect, fov: r.capFov, gw, gh, mode, back: { imgs: backs, dep: bdep }, front: { dep: fdep, frames }, pivot: zOf(dMean) };
}

/** Photos: the element matte is the cut-out, AI depth (near-dilated, softened) is the shape. */
async function photoAssets(r: Render, set: MotionSet, looks: string[], im: HTMLImageElement, W: number, H: number, aspect: number, gw: number, gh: number): Promise<MotionAssets> {
  const regs = await Promise.all(looks.map((id) => regionFor(r, id)));
  const { w, h } = regs[0]; let all = regs[0].m; for (const x of regs.slice(1)) all = union(all, x.m);
  const raw = await depthGrid((r.motion?.depth ?? r.analysis?.depth)!, gw, gh);
  const outG = maskGrid(growMask(all, w, h, 28), w, h, gw, gh).map((x) => 1 - x) as Uint8Array;
  const deps: Float32Array[] = [];
  const cache = new Map<string, Float32Array>();
  for (const [i, id] of looks.entries()) {
    const key = ownGeo(r, id) ? id : r.id;
    if (!cache.has(key)) {
      const d = key === r.id ? raw : calibrate(await depthGrid(r.motion!.depths![id], gw, gh), raw, outG);
      const inG = maskGrid(growMask(regs[i].m, w, h, 6), w, h, gw, gh);
      cache.set(key, blurGrid(nearDilate(d, inG, gw, gh, 2), gw, gh, 2));
    }
    deps.push(cache.get(key)!);
  }
  const inG0 = maskGrid(regs[0].m, w, h, gw, gh); let n = 0, sum = 0;
  for (let i = 0; i < inG0.length; i++) if (inG0[i]) { n++; sum += deps[0][i]; }
  const dMean = n ? sum / n : 0.5, zOf = (d: number) => 1 / (d + (1 - d) / set.depth);
  const bdep = calibrate(await depthGrid(r.motion!.behindDepth!, gw, gh), raw, outG);
  const backs: CanvasImageSource[] = [], frames: HTMLCanvasElement[] = [];
  for (const [i, id] of looks.entries()) {
    backs.push(await loadImage(plateOf(r, id)!));
    frames.push(cutout(id === r.id ? im : await loadImage(cur(id).url), maskCanvas(regs[i].m, w, h, W, H, 2, 2), W, H));
  }
  return { aspect, fov: r.capFov || 50, gw, gh, mode: looks.length > 1 ? "looks" : "loop", back: { imgs: backs, dep: bdep }, front: { dep: deps[0], deps, frames }, pivot: zOf(dMean) };
}

/* ---------- live player shared between the view and the tab ---------- */
let player: MotionPlayer | null = null;
export const motionPlayer = () => player;

export function MotionView({ r }: { r: Render }) {
  const set = useStore((s) => s.motion);
  const cv = useRef<HTMLCanvasElement>(null);
  const [assets, setAssets] = useState<MotionAssets | null>(null);
  const base = rootOf(r); const looks = looksFor(r, set);
  const ready = motionReady(base, set.source, looks);
  const key = JSON.stringify([base.id, looks, base.motion, set.source, set.source === "build" ? base.cuts : null]);
  useEffect(() => {
    setAssets(null); if (!ready) return; let live = true;
    loadAssets(base, set, looks).then((a) => live && setAssets(a)).catch((e) => useStore.getState().set({ error: String(e) }));
    return () => { live = false; };
  }, [key, ready]);
  useEffect(() => {
    if (!assets) return;
    const c = cv.current!; const p = new MotionPlayer(c, assets, set); player = p;
    const fit = () => { const b = c.getBoundingClientRect(); p.size(Math.round(b.width * devicePixelRatio), Math.round(b.height * devicePixelRatio)); };
    fit(); const ro = new ResizeObserver(fit); ro.observe(c);
    let raf = 0; const t0 = performance.now();
    const loop = (now: number) => {
      const s = useStore.getState().motion; p.set = s;
      if (!(p as any).recording) p.frame(s.playing ? ((now - t0) / 1000 / s.duration) % 1 : 0);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); p.dispose(); if (player === p) player = null; };
  }, [assets, set.depth]);
  return <canvas ref={cv} className="stackcv motioncv" style={{ visibility: assets ? "visible" : "hidden" }} />;
}

/** Frame-exact MP4 via WebCodecs (falls back to real-time MediaRecorder where WebCodecs H.264 is missing). */
export async function record(r: Render, set: MotionSet, onProgress: (p: number) => void) {
  const p = player; if (!p) return;
  const W = 1920, H = Math.round(W / p.a.aspect / 2) * 2, fps = 30;
  const once = p.a.mode !== "loop";
  const N = Math.round(set.duration * fps) + (once ? fps : 0);
  const tAt = (k: number) => once ? Math.min(1, k / (set.duration * fps)) : k / N;
  const name = `abe_${r.id}_${p.a.mode === "looks" ? "light" : set.source}_${set.move}`;
  const save = (blob: Blob, ext: string) => { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `${name}.${ext}`; a.click(); };
  (p as any).recording = true; p.size(W, H);
  try {
    const codec = "avc1.640033";
    const ok = typeof VideoEncoder !== "undefined" && (await VideoEncoder.isConfigSupported({ codec, width: W, height: H })).supported;
    if (ok) {
      const { Muxer, ArrayBufferTarget } = await import("mp4-muxer");
      const muxer = new Muxer({ target: new ArrayBufferTarget(), video: { codec: "avc", width: W, height: H, frameRate: fps }, fastStart: "in-memory" });
      let fail: any = null;
      const enc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: (e) => (fail = e) });
      enc.configure({ codec, width: W, height: H, bitrate: 16e6, framerate: fps });
      for (let k = 0; k < N; k++) {
        p.frame(tAt(k));
        const f = new VideoFrame(p.canvas, { timestamp: Math.round(k * 1e6 / fps), duration: Math.round(1e6 / fps) });
        enc.encode(f, { keyFrame: k % (fps * 2) === 0 }); f.close(); onProgress(k / N);
        if (enc.encodeQueueSize > 8) await new Promise((ok) => setTimeout(ok, 5));
        if (fail) throw fail;
      }
      await enc.flush(); muxer.finalize();
      save(new Blob([(muxer.target as any).buffer], { type: "video/mp4" }), "mp4");
      return;
    }
    const stream = (p.canvas as any).captureStream(0) as MediaStream; const track = stream.getVideoTracks()[0] as any;
    const mime = ["video/mp4;codecs=avc1", "video/webm;codecs=vp9", "video/webm"].find((m) => MediaRecorder.isTypeSupported(m))!;
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 16e6 }); const chunks: Blob[] = [];
    rec.ondataavailable = (e) => chunks.push(e.data); const done = new Promise((ok) => (rec.onstop = ok));
    rec.start();
    for (let k = 0; k < N; k++) { p.frame(tAt(k)); track.requestFrame?.(); onProgress(k / N); await new Promise((ok) => setTimeout(ok, 1000 / fps)); }
    rec.stop(); await done;
    save(new Blob(chunks, { type: mime }), mime.includes("mp4") ? "mp4" : "webm");
  } finally {
    (p as any).recording = false;
    const b = p.canvas.getBoundingClientRect(); p.size(Math.round(b.width * devicePixelRatio), Math.round(b.height * devicePixelRatio));
  }
}

/** Make Dusk and Night variants of the base render (same camera / massing), if missing. With a weather / season
 *  (rain, snow, autumn…) the day itself is relit too, so the whole sequence runs in that condition. */
export async function addEvening(base: Render, more = "", c?: Cond) {
  const s = useStore.getState(); const plain = isPlain(c);
  const dayLike = (x: Render) => x.lightId !== "blue" && x.lightId !== "night";
  const hasDay = !plain && variantsOf(base).some((x) => x.id !== base.id && !x.edit && dayLike(x) && fits(x, c));
  const lights = plain || hasDay ? ["blue", "night"] : [base.lightId && dayLike(base) ? base.lightId : "golden", "blue", "night"];
  const want = lights.filter((l) => !variantsOf(base).some((x) => x.id !== base.id && x.lightId === l && !x.edit && fits(x, plain ? undefined : c)));
  const keep = [!c?.w || c.w === "clear" ? "Keep the ground dry and the sky clear: no snow, no frost, no rain, no fog" : "", !c?.se ? "Keep the same season and vegetation as the original" : ""].filter(Boolean).join(". ");
  const made: string[] = [];
  const one = async (lightId: string, from?: Render) => {
    const key = `motion:relight_${lightId}${plain ? "" : `_${c?.w ?? ""}${c?.se ?? ""}`}`;
    job(key, "run");
    try {
      const res = await jobFetch("/api/relight", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId: s.projectId, renderId: base.id, image: (from ?? base).url, fromId: from?.id, lightId, weatherId: c?.w || "clear", seasonId: c?.se || undefined, aspect: base.aspect,
          extra: `${keep}${more.trim() ? `${keep ? ". " : ""}Also: ${more.trim()}` : ""}` }) });
      const j = await res.json(); if (!res.ok) throw new Error(j.error || `HTTP ${res.status}`);
      const v: Render = { ...base, id: j.id, url: j.url, created: Date.now(), ms: j.ms, parentId: base.id, lightId, weatherId: c?.w || "clear", seasonId: c?.se || undefined, edit: undefined, batch: undefined, renoTl: undefined,
        analysis: undefined, layers: undefined, cuts: undefined, motion: undefined };
      useStore.setState((st) => ({ renders: [v, ...st.renders] })); made.push(j.id); job(key, null); return v;
    } catch (e: any) { job(key, "err"); useStore.getState().set({ error: String(e.message || e) }); }
  };
  // Night is relit from the dusk image (no sun left to remove, so it comes out properly dark); the others from the base.
  const duskOf = () => variantsOf(base).find((x) => x.id !== base.id && x.lightId === "blue" && !x.edit && fits(x, plain ? undefined : c));
  const early = await Promise.all(want.filter((l) => l !== "night").map((l) => one(l)));
  if (want.includes("night")) { const dusk = early.find((x) => x?.lightId === "blue") ?? duskOf(); await one("night", dusk); }
  if (!plain) return;
  const m = useStore.getState().motion;
  useStore.getState().set({ motion: { ...m, seq: [...new Set([...m.seq.length ? m.seq : [base.id], ...made])] } });
}

export function MotionTab() {
  const s = useStore();
  const r = s.renders.find((x) => x.id === s.viewing);
  const [rec, setRec] = useState<number | null>(null);
  if (!r) return <p className="hint">Open a render from the roll under the viewport to animate it.</p>;
  const base = rootOf(r);
  const photo = !volumesOf(base).length;
  const m = s.motion; const up = (p: Partial<MotionSet>) => s.set({ motion: { ...m, ...p } });
  const hasBuild = volumesOf(base).some((v) => base.cuts?.[v.id]?.stages?.plot);
  const looks = looksFor(r, m);
  const ready = motionReady(base, m.source, looks);
  const running = Object.keys(s.jobs).filter((k) => k.startsWith("motion:") && s.jobs[k] === "run");
  const vars = variantsOf(base);
  const toggle = (id: string) => up({ seq: m.seq.includes(id) ? m.seq.filter((x) => x !== id) : [...m.seq, id] });
  const busyText = running.some((k) => k.includes("relight_")) ? "Relighting dusk + night…" : running.some((k) => k.includes("behind") || k.includes("plate_")) ? `Rebuilding the scene behind the building${looks.length > 1 ? ` (${looks.length} lights)` : ""}…` : "Reading depth…";
  return (
    <>
      <section>
        <div className="shead"><h3>Camera move</h3><span className="mono">2.5D</span></div>
        {photo ? <p className="hint" style={{ margin: 0 }}>Photo: the building is cut out with its element matte (Renovate tab), the street behind it is rebuilt, and both are pushed into depth from an AI depth map.{!base.parts && " The element matte is made first (one call)."}</p> :
        <p className="hint" style={{ margin: 0 }}>The building is cut out with its massing mask, the scene behind it is rebuilt once, and both are pushed into depth from AI depth maps. At rest it is the render, pixel for pixel.</p>}
        <div className="seg">
          <button className={m.source === "render" ? "on" : ""} onClick={() => up({ source: "render" })}>Render</button>
          <button className={m.source === "build" ? "on" : ""} disabled={!hasBuild} title={hasBuild ? "" : "Build a construction timeline in the Cutaway tab first"} onClick={() => up({ source: "build" })}>Construction</button>
        </div>
        {!ready && (
          <button className="pill wide" disabled={running.length > 0} onClick={() => prepareMotion(base, m.source, looks)}>
            {running.length ? <><Loader2 size={15} className="spin" /> {busyText}</> : <><Clapperboard size={15} /> {base.motion?.behind && m.source === "render" ? `Prepare ${looks.length - looks.filter((id) => plateOf(base, id)).length} more light${looks.length > 2 ? "s" : ""}` : "Prepare camera move"}</>}
          </button>
        )}
        <div className="movegrid">
          {MOVES.map((x) => <button key={x.key} className={`stg ${m.move === x.key ? "on" : ""}`} onClick={() => up({ move: x.key })}>{x.label}</button>)}
        </div>
        <label className="slider"><span>Amount</span><input type="range" min={0.2} max={2} step={0.05} value={m.amount} onChange={(e) => up({ amount: +e.target.value })} /><em className="mono">{m.amount.toFixed(2)}</em></label>
        <label className="slider"><span>Depth</span><input type="range" min={1.5} max={12} step={0.5} value={m.depth} onChange={(e) => up({ depth: +e.target.value })} /><em className="mono">{m.depth.toFixed(1)}</em></label>
        <label className="slider"><span>Seconds</span><input type="range" min={3} max={14} step={1} value={m.duration} onChange={(e) => up({ duration: +e.target.value })} /><em className="mono">{m.duration}s</em></label>
        <div className="liftrow">
          <button className="roundbtn sm" disabled={!ready} onClick={() => up({ playing: !m.playing })}>{m.playing ? <Pause size={16} /> : <Play size={16} />}</button>
          <button className="pill wide" disabled={!ready || rec !== null} onClick={async () => { setRec(0); try { await record(base, m, setRec); } finally { setRec(null); } }}>
            {rec !== null ? <><Loader2 size={15} className="spin" /> Recording {Math.round(rec * 100)}%</> : <><Download size={15} /> Record video (1920 px)</>}
          </button>
        </div>
        {m.source === "build" && <p className="hint" style={{ margin: 0 }}>Construction plays once: empty plot → {STAGES.length - 1} stages fade in while the camera moves, then holds on the finished building.</p>}
      </section>
      {m.source === "render" && (
        <section>
          <div className="shead"><h3>{photo ? "Before → after" : "Light sequence"}</h3><span className="mono">{looks.length > 1 ? `${looks.length} lights` : "off"}</span></div>
          <p className="hint" style={{ margin: 0 }}>{photo ? "Pick the photo and its edits (materials, renovation, relights) and the move plays once, fading from one to the next. A renovation that changes the outline gets its own element matte + depth (two extra calls)." : <>Pick two or more lights of this render (relit variants keep its camera) and the move plays once, fading from one to the next — e.g. golden hour → dusk → night.</>}</p>
          <div className="looks">
            {vars.map((x) => (
              <button key={x.id} className={`look ${m.seq.includes(x.id) ? "on" : ""}`} onClick={() => toggle(x.id)}>
                <img src={x.url} alt="" /><span>{lookLabel(x) || "Base"}</span>{m.seq.includes(x.id) && <b>{looks.indexOf(x.id) + 1 || "·"}</b>}
              </button>
            ))}
          </div>
          <button className="pill wide" disabled={running.length > 0 || ["blue", "night"].every((l) => vars.some((x) => x.lightId === l && (!x.weatherId || x.weatherId === "clear") && !x.seasonId))} onClick={() => addEvening(base, useStore.getState().relightExtra)}>
            {running.some((k) => k.includes("relight_")) ? <><Loader2 size={15} className="spin" /> Relighting…</> : <><Clapperboard size={15} /> Add clean Dusk + Night variants</>}
          </button>
        </section>
      )}
      <ReelSection viewing={r} />
    </>
  );
}
