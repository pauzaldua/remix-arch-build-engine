/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from "react";
import { clientUid } from "../lib/localStore";
import { UPLOAD_RIGHTS_DISCLAIMER } from "./Settings";
import { Loader2, ScanSearch, Paintbrush, Hammer, X, ImagePlus, Crosshair, Play, Pause } from "lucide-react";
import { useStore, type Render } from "../store";
import { PART_PALETTE, PARTS_BY_SCENE, SCENES, MATERIALS, RENO_SETS, INTENSITY, STYLES, SEG_PALETTE, aspectValue, nearestAspect, type Scene } from "../../shared/presets";
import { loadAnalysis, type Analysis } from "../lib/layers";
import { analyzeCurrent } from "./LayersTab";
import { loadImage, morph } from "../lib/layers";
import { baseSize, maskCanvas, drawThrough, newCanvas } from "../lib/cut";
import { getPose } from "../lib/view";
import { VideoBtn } from "./VideoBtn";
import { jobFetch } from "../lib/jobs";

const rgb = (c: number[]) => `rgb(${c.join(",")})`;
async function post(url: string, body: any) {
  const r = await jobFetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json(); if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`); return j;
}

/* ---------- element matte ---------- */
export interface Parts { w: number; h: number; ids: Uint8Array; counts: number[] }
const cache = new Map<string, Promise<Parts>>();
export function loadParts(url: string, aspect: number) {
  if (!cache.has(url)) cache.set(url, (async () => {
    const w = 1024, h = Math.round(1024 / aspect), im = await loadImage(url);
    const c = newCanvas(w, h), x = c.getContext("2d")!; x.imageSmoothingEnabled = false; x.drawImage(im, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data, ids = new Uint8Array(w * h), counts = new Array(PART_PALETTE.length).fill(0);
    for (let i = 0; i < w * h; i++) {
      let best = 0, bd = 1e9;
      for (let k = 0; k < PART_PALETTE.length; k++) { const p = PART_PALETTE[k]; const dd = (d[i * 4] - p[0]) ** 2 + (d[i * 4 + 1] - p[1]) ** 2 + (d[i * 4 + 2] - p[2]) ** 2; if (dd < bd) { bd = dd; best = k; } }
      ids[i] = best; counts[best]++;
    }
    return { w, h, ids, counts: counts.map((v) => v / (w * h)) };
  })());
  return cache.get(url)!;
}
export function useParts(r: Render | undefined) {
  const [p, setP] = useState<Parts | null>(null);
  useEffect(() => { setP(null); if (!r?.parts) return; let live = true; loadParts(r.parts, aspectValue(r.aspect)).then((v) => live && setP(v)); return () => { live = false; }; }, [r?.parts]);
  return p;
}
const partMask = (p: Parts, sel: number[]) => { const m = new Uint8Array(p.w * p.h); for (let i = 0; i < m.length; i++) if (sel.includes(p.ids[i])) m[i] = 1; return m; };

const job = (busy: string | null) => useStore.getState().set({ busy, error: busy ? null : useStore.getState().error });

export const sceneOf = (r: Render): Scene => r.scene ?? "building";
export const schemeOf = (r: Render) => PARTS_BY_SCENE[r.partsScene ?? "building"];
/** Element matte only counts if it was made for the scene type currently chosen. */
export const partsFor = (r: Render) => (r.partsScene ?? "building") === sceneOf(r) ? r.parts : undefined;

export async function findParts(r: Render) {
  const scene = sceneOf(r);
  job(scene === "interior" ? "Finding walls, floor, ceiling, furniture…" : scene === "outdoor" ? "Finding paving, planting, walls…" : "Finding architectural elements…");
  try { const j = await post("/api/parts", { projectId: useStore.getState().projectId, renderId: r.id, image: r.url, aspect: r.aspect, scene }); useStore.getState().updateRender(r.id, { parts: j.url, partsScene: scene }); }
  catch (e: any) { useStore.getState().set({ error: String(e.message || e) }); } finally { job(null); }
}

/** New child render, added to the roll and opened with the before/after wipe in the middle. */
function addChild(r: Render, id: string, url: string, ms: number, edit: string, keepParts: boolean, batch?: string, view = true) {
  const v: Render = { ...r, id, url, created: Date.now(), ms, parentId: r.id, edit, parts: keepParts ? r.parts : undefined, partsScene: keepParts ? r.partsScene : undefined,
    analysis: undefined, layers: undefined, cuts: undefined, motion: undefined, batch, renoTl: undefined };
  useStore.setState((s) => ({ renders: [v, ...s.renders], ...(view ? { viewing: id, compare: 0.5, ghost: 0, reno: { ...s.reno, parts: [], view: "image" as const, target: [], picking: false } } : {}) }));
}
/** Run an edit n times in parallel (variations); the first one to land is opened, all share a batch id. */
async function times(n: number, fn: (batch: string | undefined, isFirst: () => boolean) => Promise<void>) {
  const batch = n > 1 ? `b_${Date.now().toString(36)}` : undefined; let first = true;
  const isFirst = () => { const f = first; first = false; return f; };
  const res = await Promise.allSettled(Array.from({ length: n }, () => fn(batch, isFirst)));
  const bad = res.find((x) => x.status === "rejected") as PromiseRejectedResult | undefined;
  if (bad) useStore.getState().set({ error: String(bad.reason?.message || bad.reason) });
}

export async function applyMaterial(r: Render, p: Parts, sel: number[], matId: string, custom: string) {
  const mat = MATERIALS.find((m) => m.id === matId); const label = custom.trim() || mat?.name || "Material";
  const sc = schemeOf(r); const what = sel.map((i) => sc.what[i]).join(" and ");
  const n = useStore.getState().variations || 1;
  job(`Changing ${sel.map((i) => sc.names[i].toLowerCase()).join(" + ")} to ${label.toLowerCase()}${n > 1 ? ` (${n} options)` : ""}…`);
  try {
    const s = useStore.getState(); const { im, W, H } = await baseSize(r.url);
    const sm = partMask(p, sel);
    const forModel = maskCanvas(morph(sm, p.w, p.h, 1, true), p.w, p.h, W, H, 0, 0);
    const mc = newCanvas(W, H), mx = mc.getContext("2d")!; mx.fillStyle = "#000"; mx.fillRect(0, 0, W, H); mx.drawImage(forModel, 0, 0);
    await times(n, async (batch, isFirst) => {
      const j = await post("/api/material", { projectId: s.projectId, renderId: r.id, image: r.url, mask: mc.toDataURL("image/png"), materialId: matId, custom, what, aspect: r.aspect });
      // lock everything outside the selection: base + new material only inside the (slightly grown, feathered) mask
      const raw = await loadImage(j.raw); const out = newCanvas(W, H), ox = out.getContext("2d")!;
      ox.drawImage(im, 0, 0, W, H); drawThrough(ox, raw, maskCanvas(sm, p.w, p.h, W, H, 3, 2));
      const url = out.toDataURL("image/jpeg", 0.92);
      addChild(r, j.id, url, j.ms, `${sel.map((i) => sc.names[i]).join(" + ")} → ${label}`, true, batch, isFirst());
    });
  } catch (e: any) { useStore.getState().set({ error: String(e.message || e) }); } finally { job(null); }
}

/** Target picked on the object-ID matte: the model is told to change only that area, and the result is composited back
 *  inside it (grown a little, and upward so an added storey survives), so everything else stays the original pixels. */
function targetMasks(a: Analysis, ids: number[]) {
  const { w, h } = a, m = new Uint8Array(w * h); let y0 = h, y1 = 0;
  for (let i = 0; i < m.length; i++) if (ids.includes(a.ids[i])) { m[i] = 1; const y = Math.floor(i / w); if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const comp = morph(m, w, h, 8, true), up = Math.round((y1 - y0) * 0.25);
  for (let x = 0; x < w; x++) { let top = -1; for (let y = 0; y < h; y++) if (comp[y * w + x]) { top = y; break; } if (top > 0) for (let y = Math.max(0, top - up); y < top; y++) comp[y * w + x] = 1; }
  return { model: morph(m, w, h, 3, true), comp, w, h };
}

export async function renovate(r: Render, o: { ids: string[]; extra: string; intensity: number; keep: boolean; styleId: string; target: number[] }) {
  const scene = sceneOf(r), set = RENO_SETS[scene];
  job(scene === "interior" ? "Renovating the room…" : scene === "outdoor" ? "Renovating the space…" : "Renovating the building…");
  try {
    const s = useStore.getState();
    const items = o.ids.map((id) => set.find((x) => x.id === id)!.prompt);
    let mask: string | undefined, tm: ReturnType<typeof targetMasks> | null = null;
    const { im, W, H } = await baseSize(r.url);
    if (o.target.length && r.analysis) {
      tm = targetMasks((await loadAnalysis(r, aspectValue(r.aspect)))!, o.target);
      const mc = newCanvas(W, H), mx = mc.getContext("2d")!; mx.fillStyle = "#000"; mx.fillRect(0, 0, W, H); mx.drawImage(maskCanvas(tm.model, tm.w, tm.h, W, H), 0, 0); mask = mc.toDataURL("image/png");
    }
    const names = o.ids.map((id) => set.find((x) => x.id === id)!.name);
    const tags = [o.intensity !== 1 ? INTENSITY[o.intensity].toLowerCase() : "", o.keep ? "keep character" : "", o.styleId ? STYLES.find((x) => x.id === o.styleId)?.name ?? "" : ""].filter(Boolean);
    const label = `Renovated: ${[...names, o.extra.trim()].filter(Boolean).join(", ")}${tags.length ? ` (${tags.join(", ")})` : ""}${tm ? " · target only" : ""}`;
    await times(useStore.getState().variations || 1, async (batch, isFirst) => {
      const j = await post("/api/renovate", { projectId: s.projectId, renderId: r.id, image: r.url, items, extra: o.extra, aspect: r.aspect, scene, intensity: o.intensity, keep: o.keep, styleId: o.styleId || undefined, mask });
      let url = j.url;
      if (j.raw && tm) {
        const raw = await loadImage(j.url); const out = newCanvas(W, H), ox = out.getContext("2d")!;
        ox.drawImage(im, 0, 0, W, H); drawThrough(ox, raw, maskCanvas(tm.comp, tm.w, tm.h, W, H, 0, 3));
        url = out.toDataURL("image/jpeg", 0.92);
      }
      addChild(r, j.id, url, j.ms, label, false, batch, isFirst());
      useStore.getState().updateRender(j.id, { scene });
    });
  } catch (e: any) { useStore.getState().set({ error: String(e.message || e) }); } finally { job(null); }
}

/** Import a real photo as a "render" without massing: crop to the nearest supported aspect. */
export async function importPhoto(given?: File, opts: { tab?: string; scene?: Scene } = {}) {
  const f = given ?? await new Promise<File | null>((ok) => { const i = document.createElement("input"); i.type = "file"; i.accept = "image/*"; i.onchange = () => ok(i.files?.[0] ?? null); i.click(); });
  if (!f) return null;
  job("Importing photo…");
  let objUrl = "";
  try {
    objUrl = URL.createObjectURL(f); const im = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = objUrl; });
    const aspect = nearestAspect(im.naturalWidth / im.naturalHeight), a = aspectValue(aspect);
    let sw = im.naturalWidth, sh = im.naturalHeight; if (sw / sh > a) sw = sh * a; else sh = sw / a;
    const W = Math.min(1280, Math.round(sw)), H = Math.round(W / a);
    const c = newCanvas(W, H); c.getContext("2d")!.drawImage(im, (im.naturalWidth - sw) / 2, (im.naturalHeight - sh) / 2, sw, sh, 0, 0, W, H);
    const dataUrl = c.toDataURL("image/jpeg", 0.86);
    const id = clientUid("r");
    const pose = getPose() ?? { pos: [30, 20, 30], target: [0, 0, 0], fov: 40 };
    const r: Render = { id, url: dataUrl, created: Date.now(), camera: pose as any, aspect, styleId: "", settingId: "", lightId: "", extra: "", ms: 0,
      capFov: (pose as any).fov ?? 40, volumes: [], photo: true, edit: f.name.replace(/\.[^.]+$/, ""), ...(opts.scene ? { scene: opts.scene } : {}) };
    useStore.setState((st) => ({ renders: [r, ...st.renders], viewing: r.id, compare: 1, ghost: 0, tab: (opts.tab ?? "Renovate") as any }));
    return r;
  } catch (e: any) { useStore.getState().set({ error: String(e.message || e) }); return null; } finally { job(null); if (objUrl) URL.revokeObjectURL(objUrl); }
}

/* ---------- renovation timeline: as is → works start → halfway → finished ---------- */
export const RENO_STAGES = ["As is", "Works start", "Halfway", "Finished"];
const diffCache = new Map<string, Promise<{ m: Uint8Array; w: number; h: number }>>();
/** Where before and after differ (grown + closed): the timeline stages are only shown there, the rest stays the photo. */
function diffMask(beforeUrl: string, afterUrl: string) {
  const key = beforeUrl + "|" + afterUrl;
  if (!diffCache.has(key)) diffCache.set(key, (async () => {
    const [b, a] = await Promise.all([loadImage(beforeUrl), loadImage(afterUrl)]);
    const w = 512, h = Math.round(512 * b.naturalHeight / b.naturalWidth);
    const px = (im: HTMLImageElement) => { const c = newCanvas(w, h), x = c.getContext("2d")!; x.filter = "blur(1.5px)"; x.drawImage(im, 0, 0, w, h); return x.getImageData(0, 0, w, h).data; };
    const B = px(b), A = px(a); let m = new Uint8Array(w * h);
    for (let i = 0; i < m.length; i++) if (Math.abs(B[i * 4] - A[i * 4]) + Math.abs(B[i * 4 + 1] - A[i * 4 + 1]) + Math.abs(B[i * 4 + 2] - A[i * 4 + 2]) > 60) m[i] = 1;
    m = morph(morph(m, w, h, 2, false), w, h, 2, true); // drop speckle
    m = morph(morph(m, w, h, 10, true), w, h, 6, false); // close into areas
    return { m: morph(m, w, h, 6, true), w, h };
  })());
  return diffCache.get(key)!;
}
export async function drawReno(ctx: CanvasRenderingContext2D, r: Render, stage: number) {
  const parent = useStore.getState().renders.find((x) => x.id === r.parentId)!;
  const { W, H } = await baseSize(r.url); if (ctx.canvas.width !== W || ctx.canvas.height !== H) { ctx.canvas.width = W; ctx.canvas.height = H; }
  const before = await loadImage(parent.url);
  if (stage <= 0) { ctx.drawImage(before, 0, 0, W, H); return; }
  if (stage >= 3 || !r.renoTl) { ctx.drawImage(await loadImage(r.url), 0, 0, W, H); return; }
  const url = stage === 1 ? r.renoTl.strip : r.renoTl.works; ctx.drawImage(before, 0, 0, W, H); if (!url) return;
  const d = await diffMask(parent.url, r.url);
  drawThrough(ctx, await loadImage(url), maskCanvas(d.m, d.w, d.h, W, H, 0, 6));
}
export async function buildRenoTimeline(r: Render) {
  const s = useStore.getState(); const parent = s.renders.find((x) => x.id === r.parentId)!; const scene = sceneOf(r);
  job("Building the renovation timeline (2 stages in parallel)…");
  try {
    const { W, H } = await baseSize(r.url);
    const jpg = async (u: string) => { const c = newCanvas(W, H); c.getContext("2d")!.drawImage(await loadImage(u), 0, 0, W, H); return c.toDataURL("image/jpeg", 0.92); };
    const [b, a] = await Promise.all([jpg(parent.url), jpg(r.url)]);
    const ids = { projectId: s.projectId, renderId: r.id, aspect: r.aspect };
    const strip = scene === "interior" ? "renoStripInterior" : scene === "outdoor" ? "renoStripOutdoor" : "renoStripBuilding";
    const [st, wk] = await Promise.all([post("/api/edit", { ...ids, op: strip, tag: "reno_strip", images: [b, a] }), post("/api/edit", { ...ids, op: "renoWorks", tag: "reno_works", images: [b, a] })]);
    useStore.getState().updateRender(r.id, { renoTl: { strip: st.url, works: wk.url } });
    useStore.getState().set({ renoStage: 0, compare: 1 });
  } catch (e: any) { useStore.getState().set({ error: String(e.message || e) }); } finally { job(null); }
}
function RenoTimeline({ r }: { r: Render }) {
  const s = useStore(); const [play, setPlay] = useState(false);
  useEffect(() => { if (!play) return; const t = setInterval(() => { const st = useStore.getState(); st.set({ renoStage: ((st.renoStage ?? 0) + 1) % 4, compare: 1 }); }, 1100); return () => clearInterval(t); }, [play]);
  useEffect(() => () => { useStore.getState().set({ renoStage: null }); }, [r.id]);
  return (
    <section>
      <div className="shead"><h3>Renovation timeline</h3><span className="mono">{r.renoTl ? "4 stages" : ""}</span></div>
      {!r.renoTl ? (
        <>
          <p className="hint" style={{ margin: 0 }}>As is → works start (scaffolding / stripped) → halfway → finished. Two calls; the stages only change the parts that the renovation changes, everything else stays the photo.</p>
          <button className="pill wide" disabled={!!s.busy} onClick={() => buildRenoTimeline(r)}>{s.busy ? <Loader2 size={15} className="spin" /> : <Hammer size={15} />} Build renovation timeline</button>
        </>
      ) : (
        <div className="liftrow">
          <button className="roundbtn sm" onClick={() => setPlay(!play)}>{play ? <Pause size={16} /> : <Play size={16} />}</button>
          <div className="seg grow">{RENO_STAGES.map((n, i) => <button key={n} className={s.renoStage === i ? "on" : ""} onClick={() => { setPlay(false); s.set({ renoStage: i, compare: 1 }); }}>{n}</button>)}</div>
        </div>
      )}
      {r.renoTl && (
        <VideoBtn name={`${r.id}_works`} n={4} draw={(c, k) => drawReno(c, r, k)} label="Save the works as video" />
      )}
    </section>
  );
}

/* ---------- viewer overlay: element tint / target pick + click ---------- */
const rgbA = (c: number[], a: number) => [c[0], c[1], c[2], a];
export function RenovateOverlay({ r }: { r: Render }) {
  const s = useStore(); const pr = partsFor(r); const p = useParts(pr ? r : undefined); const cv = useRef<HTMLCanvasElement>(null);
  const [a, setA] = useState<Analysis | null>(null);
  useEffect(() => { setA(null); if (!r.analysis) return; let live = true; loadAnalysis(r, aspectValue(r.aspect))!.then((v) => live && setA(v)); return () => { live = false; }; }, [r.analysis?.seg]);
  const picking = s.reno.picking && !!a;
  useEffect(() => {
    const c = cv.current!; const x = c.getContext("2d")!;
    if (picking && a) { // target: tint the picked objects
      c.width = a.w; c.height = a.h; const d = x.createImageData(a.w, a.h);
      for (let i = 0; i < a.ids.length; i++) if (s.reno.target.includes(a.ids[i])) d.data.set([90, 170, 255, 130], i * 4);
      x.putImageData(d, 0, 0); return;
    }
    if (!p) { x.clearRect(0, 0, c.width, c.height); return; }
    c.width = p.w; c.height = p.h; const d = x.createImageData(p.w, p.h);
    const showAll = s.reno.view === "parts";
    for (let i = 0; i < p.ids.length; i++) {
      const k = p.ids[i]; const on = s.reno.parts.includes(k);
      if (showAll && k !== PART_PALETTE.length - 1) d.data.set(rgbA(PART_PALETTE[k], on ? 230 : 150), i * 4);
      else if (on) d.data.set([255, 70, 160, 120], i * 4);
    }
    x.putImageData(d, 0, 0);
  }, [p, a, picking, s.reno]);
  const onPick = (e: React.PointerEvent) => {
    const b = (e.currentTarget as HTMLElement).getBoundingClientRect(), u = (e.clientX - b.left) / b.width, v = (e.clientY - b.top) / b.height;
    if (picking && a) {
      const k = a.ids[Math.max(0, Math.min(a.h - 1, Math.floor(v * a.h))) * a.w + Math.max(0, Math.min(a.w - 1, Math.floor(u * a.w)))];
      const target = s.reno.target.includes(k) ? s.reno.target.filter((x) => x !== k) : [...s.reno.target, k];
      s.set({ reno: { ...s.reno, target } }); return;
    }
    if (!p) return;
    const k = p.ids[Math.max(0, Math.min(p.h - 1, Math.floor(v * p.h))) * p.w + Math.max(0, Math.min(p.w - 1, Math.floor(u * p.w)))]; if (k === PART_PALETTE.length - 1) return;
    s.set({ reno: { ...s.reno, parts: s.reno.parts.includes(k) ? s.reno.parts.filter((x) => x !== k) : [...s.reno.parts, k] } });
  };
  return (<>
    <canvas ref={cv} className="tintcv" style={{ imageRendering: "pixelated" }} />
    {(p || picking) && <div className="pickzone" onPointerDown={onPick} title={picking ? "Click the building / area to renovate" : "Click an element to select it"} />}
  </>);
}

/* ---------- side panel ---------- */
export function RenovateTab() {
  const s = useStore();
  const r = s.renders.find((x) => x.id === s.viewing);
  const scene = r ? sceneOf(r) : "building";
  const pr = r ? partsFor(r) : undefined;
  const p = useParts(pr ? r : undefined);
  const [mat, setMat] = useState("redbrick"); const custom = s.matCustom; const setCustom = (v: string) => s.set({ matCustom: v });
  const [items, setItems] = useState<Record<Scene, string[]>>({ building: ["insulate", "windows", "greenroof"], interior: ["floor", "paint", "light"], outdoor: ["clear", "paving", "planting"] });
  const extra = s.renoExtra; const [intensity, setIntensity] = useState(1); const [keep, setKeep] = useState(false); const [styleId, setStyleId] = useState("");
  if (!r) return (
    <>
      <p className="hint">Open a render, or bring in a photo of a real building, room or garden to renovate it.</p>
      <button className="pill wide" onClick={() => importPhoto()} disabled={!!s.busy}><ImagePlus size={15} /> Import a photo</button>
      <p className="hint" style={{ fontSize: 11, opacity: 0.78 }}>{UPLOAD_RIGHTS_DISCLAIMER}</p>
    </>
  );
  const sc = PARTS_BY_SCENE[scene];
  const sel = s.reno.parts; const setSel = (parts: number[]) => s.set({ reno: { ...s.reno, parts } });
  const cur = items[scene]; const setCur = (v: string[]) => setItems({ ...items, [scene]: v });
  const tgt = s.reno.target, setReno = (q: Partial<typeof s.reno>) => s.set({ reno: { ...s.reno, ...q } });
  return (
    <>
      {r.edit && <p className="hint" style={{ marginTop: 0 }}>{r.photo && !r.parentId ? "Photo: " : ""}{r.edit}{r.parentId ? " — drag across the image to compare before / after." : ""}</p>}
      {r.parentId && r.edit?.startsWith("Renovated") && <RenoTimeline r={r} />}
      <section>
        <div className="shead"><h3>The image shows</h3></div>
        <div className="seg">
          {SCENES.map((x) => <button key={x.id} className={scene === x.id ? "on" : ""} onClick={() => { s.updateRender(r.id, { scene: x.id }); setReno({ parts: [], view: "image" }); }}>{x.name}</button>)}
        </div>
      </section>
      <section>
        <div className="shead"><h3>Elements</h3><span className="mono">{p ? `${sel.length} selected` : ""}</span></div>
        {!pr ? (
          <>
            <p className="hint" style={{ margin: 0 }}>Nano Banana 3 splits the {scene === "interior" ? "room into walls, floor, ceiling, windows, doors, kitchen, furniture and fixtures" : scene === "outdoor" ? "space into paving, planting, walls & fences, structures, water, furniture and the buildings around it" : "building into walls, glass, frames, balconies, roof, ground floor, trims and paving"} (one call, about a minute).</p>
            <button className="pill wide" onClick={() => findParts(r)} disabled={!!s.busy}>{s.busy ? <Loader2 size={15} className="spin" /> : <ScanSearch size={15} />} Find elements</button>
          </>
        ) : (
          <>
            <div className="seg">
              <button className={s.reno.view === "image" ? "on" : ""} onClick={() => setReno({ view: "image", picking: false })}>Image</button>
              <button className={s.reno.view === "parts" ? "on" : ""} onClick={() => setReno({ view: "parts", picking: false })}>Elements</button>
            </div>
            <div className="idchips">
              {p && sc.names.map((n, i) => i < PART_PALETTE.length - 1 && p.counts[i] > 0.002 && (
                <button key={i} className={`idchip ${sel.includes(i) ? "on" : ""}`} onClick={() => { setReno({ picking: false }); setSel(sel.includes(i) ? sel.filter((x) => x !== i) : [...sel, i]); }}>
                  <span className="psw" style={{ background: rgb(PART_PALETTE[i]) }} />{n}
                </button>
              ))}
              {sel.length > 0 && <button className="idchip clear" onClick={() => setSel([])}><X size={12} /> clear</button>}
            </div>
          </>
        )}
      </section>
      {pr && (
        <section>
          <div className="shead"><h3>Material</h3></div>
          <div className="mats">
            {MATERIALS.filter((m) => !m.scenes || m.scenes.includes(scene)).map((m) => (
              <button key={m.id} className={`mat ${mat === m.id && !custom.trim() ? "on" : ""}`} title={m.prompt} onClick={() => { setMat(m.id); setCustom(""); }}>
                <span style={{ background: m.swatch }} />{m.name}
              </button>
            ))}
          </div>
          <p className="hint" style={{ margin: 0 }}>{custom.trim() ? <>Custom material: <b>{custom.trim()}</b> (from the prompt box) <button className="mini" onClick={() => setCustom("")}>use the tiles</button></> : "…or describe your own in the prompt box (Material)."}</p>
          <button className="pill wide dark" disabled={!p || !sel.length || !!s.busy} onClick={() => p && applyMaterial(r, p, sel, mat, custom)}>
            {s.busy ? <Loader2 size={15} className="spin" /> : <Paintbrush size={15} />} {sel.length ? `Apply to ${sel.map((i) => sc.names[i].toLowerCase()).join(" + ")}` : "Select elements first"}
          </button>
        </section>
      )}
      <section>
        <div className="shead"><h3>Renovate</h3><span className="mono">{tgt.length ? "target only" : "whole image"}</span></div>
        <div className="seg">
          <button className={!s.reno.picking && !tgt.length ? "on" : ""} onClick={() => setReno({ picking: false, target: [] })}>Whole image</button>
          <button className={s.reno.picking || tgt.length ? "on" : ""} onClick={() => setReno({ picking: true, view: "image", parts: [] })}><Crosshair size={13} /> Pick target</button>
        </div>
        {(s.reno.picking || tgt.length > 0) && (!r.analysis ? (
          <button className="pill wide" onClick={analyzeCurrent} disabled={!!s.busy}>{s.busy ? <Loader2 size={15} className="spin" /> : <ScanSearch size={15} />} Find objects to pick from (1 call)</button>
        ) : (
          <p className="hint" style={{ margin: 0 }}>{tgt.length ? `${tgt.length} object${tgt.length > 1 ? "s" : ""} picked — only this changes; neighbours stay pixel-identical.` : "Click the building, room part or area to renovate."}</p>
        ))}
        <div className="pills">
          {RENO_SETS[scene].map((x) => <button key={x.id} className={`pill ${cur.includes(x.id) ? "on" : ""}`} title={x.prompt} onClick={() => setCur(cur.includes(x.id) ? cur.filter((v) => v !== x.id) : [...cur, x.id])}>{x.name}</button>)}
        </div>
        <div className="seg">{INTENSITY.map((n, i) => <button key={n} className={intensity === i ? "on" : ""} onClick={() => setIntensity(i)}>{n}</button>)}</div>
        <label className="toggle"><input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} /><span />Keep the character (restore, don't modernise)</label>
        <select className="namein light shapesel" value={styleId} onChange={(e) => setStyleId(e.target.value)}>
          <option value="">Style: as fits the place</option>
          {STYLES.filter((x) => x.id !== "clay").map((x) => <option key={x.id} value={x.id}>Style: {x.name}</option>)}
        </select>
        <p className="hint" style={{ margin: 0 }}>Anything else? Type it in the prompt box at the bottom.</p>
        <button className="pill wide dark" disabled={(!cur.length && !extra.trim()) || !!s.busy || ((s.reno.picking || tgt.length > 0) && !tgt.length)} onClick={() => renovate(r, { ids: cur, extra, intensity, keep, styleId, target: tgt })}>
          {s.busy ? <Loader2 size={15} className="spin" /> : <Hammer size={15} />} Renovate {tgt.length ? "the target" : scene === "interior" ? "this room" : scene === "outdoor" ? "this space" : "this building"}
        </button>
      </section>
      <button className="pill wide" onClick={() => importPhoto()} disabled={!!s.busy}><ImagePlus size={15} /> Import another photo</button>
      <p className="hint" style={{ fontSize: 11, opacity: 0.78, marginTop: 4 }}>{UPLOAD_RIGHTS_DISCLAIMER}</p>
    </>
  );
}
