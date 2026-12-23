/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from "react";
import { Layers3, Box, Play, Pause, Loader2, RotateCcw, HardHat } from "lucide-react";
import { useStore, heightOf, type Render, type Volume, type VolumeCut } from "../store";
import { ID_COLORS } from "../../shared/presets";
import { levelled, cutKind } from "../lib/shapes";
import { cutMasks, ridersOf, baseSize, maskCanvas, drawThrough, tintThrough, toJpeg, newCanvas, dollhouseGuide, type CutMasks } from "../lib/cut";
import { loadImage } from "../lib/layers";
import { VideoBtn } from "./VideoBtn";
import { jobFetch } from "../lib/jobs";

const css = (i: number) => `rgb(${ID_COLORS[i % ID_COLORS.length].join(",")})`;
export const volumesOf = (r: Render) => r.volumes ?? useStore.getState().volumes;
const cuttable = (_x: Volume) => true;
const opFor = (v: Volume, base: "plate" | "floor" | "dollhouse" | "frame") => { const k = cutKind(v); if (k === "floors") return base === "dollhouse" && (v.shape ?? "box") !== "box" ? "dollShell" : base; return base === "plate" ? (k === "shell" ? "plateShell" : "plateSolid") : base === "floor" ? (k === "shell" ? "floorShell" : "floorSolid") : base === "dollhouse" ? "dollShell" : (k === "shell" ? "frameShell" : "frameSolid"); };

const maskCache = new Map<string, CutMasks>();
export function masksFor(r: Render, vid: string, keep: number | null) {
  const k = `${r.id}|${vid}|${keep}`;
  if (!maskCache.has(k)) maskCache.set(k, cutMasks(r, volumesOf(r), vid, keep));
  return maskCache.get(k)!;
}
function andNot(a: Uint8Array, b: Uint8Array) { const o = new Uint8Array(a.length); for (let i = 0; i < a.length; i++) o[i] = a[i] && !b[i] ? 1 : 0; return o; }

export async function post(body: any) {
  const extra = useStore.getState().editExtra; // Play: the prompt spark adds a direction to the edits
  const r = await jobFetch("/api/edit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(extra && !body.op?.startsWith("depth") && body.op !== "behind" ? { ...body, extra } : body) });
  const j = await r.json(); if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`); return j.url as string;
}
function saveCut(rid: string, vid: string, patch: (c: VolumeCut) => VolumeCut) {
  useStore.setState((s) => ({ renders: s.renders.map((r) => r.id !== rid ? r : { ...r, cuts: { ...(r.cuts ?? {}), [vid]: patch(r.cuts?.[vid] ?? { floors: {} }) } }) }));
}
const job = (key: string, v: "run" | "err" | null) => useStore.setState((s) => { const j = { ...s.jobs }; if (v) j[key] = v; else delete j[key]; return { jobs: j }; });

export const GROW = 10; // px at mask resolution: covers small render-vs-massing misalignment

export async function buildLift(r: Render, v: Volume) {
  const s = useStore.getState(); const ids = { projectId: s.projectId, renderId: r.id, aspect: r.aspect };
  const { im, W, H } = await baseSize(r.url);
  const full = masksFor(r, v.id, null), stub = masksFor(r, v.id, 1);
  let plate = r.cuts?.[v.id]?.plate;
  if (!plate) {
    job(`${v.id}:plate`, "run");
    try {
      const { morph } = await import("../lib/layers");
      const rem = andNot(morph(full.region, full.w, full.h, GROW, true), stub.region);
      const c = newCanvas(W, H), x = c.getContext("2d")!; x.drawImage(im, 0, 0, W, H);
      tintThrough(x, maskCanvas(rem, full.w, full.h, W, H), "#ff00ff", 1);
      tintThrough(x, maskCanvas(stub.exposed, stub.w, stub.h, W, H), "#ff9600", 0.65);
      plate = await post({ ...ids, op: opFor(v, "plate"), tag: `${v.id}_plate`, images: [toJpeg(c)] });
      saveCut(r.id, v.id, (c) => ({ ...c, plate })); job(`${v.id}:plate`, null);
    } catch (e: any) { job(`${v.id}:plate`, "err"); useStore.getState().set({ error: String(e.message || e) }); return; }
  }
  const plateIm = await loadImage(plate);
  const levels = Array.from({ length: Math.max(0, v.floors - 2) }, (_, i) => i + 2).filter((k) => !useStore.getState().renders.find((x) => x.id === r.id)?.cuts?.[v.id]?.floors[k]);
  await Promise.all(levels.map(async (k) => {
    job(`${v.id}:${k}`, "run");
    try {
      const m = masksFor(r, v.id, k);
      const c = newCanvas(W, H), x = c.getContext("2d")!; x.drawImage(plateIm, 0, 0, W, H);
      drawThrough(x, im, maskCanvas(m.region, m.w, m.h, W, H, 4));
      tintThrough(x, maskCanvas(m.exposed, m.w, m.h, W, H), "#ff9600", 0.65);
      const url = await post({ ...ids, op: opFor(v, "floor"), tag: `${v.id}_f${k}`, images: [toJpeg(c)] });
      saveCut(r.id, v.id, (c) => ({ ...c, floors: { ...c.floors, [k]: url } })); job(`${v.id}:${k}`, null);
    } catch { job(`${v.id}:${k}`, "err"); }
  }));
}

export async function buildDollhouse(r: Render, v: Volume) {
  const s = useStore.getState(); job(`${v.id}:doll`, "run");
  try {
    const { im, W, H } = await baseSize(r.url);
    const c = newCanvas(W, H); c.getContext("2d")!.drawImage(im, 0, 0, W, H);
    const guide = dollhouseGuide(r, volumesOf(r), v.id);
    const url = await post({ projectId: s.projectId, renderId: r.id, aspect: r.aspect, op: opFor(v, "dollhouse"), tag: `${v.id}_doll`, images: [toJpeg(c), guide] });
    saveCut(r.id, v.id, (c) => ({ ...c, dollhouse: url })); job(`${v.id}:doll`, null);
  } catch (e: any) { job(`${v.id}:doll`, "err"); useStore.getState().set({ error: String(e.message || e) }); }
}

export const STAGES = [
  { key: "plot", label: "Empty plot" }, { key: "dig", label: "Foundations" },
  { key: "f1", label: "Frame ⅓" }, { key: "f2", label: "Frame ⅔" }, { key: "f3", label: "Frame complete" },
  { key: "facade", label: "Facade" }, { key: "done", label: "Finished" },
] as const;
export const frameKeep = (v: Volume, key: string) => {
  const k = key === "f1" ? Math.ceil(v.floors / 3) : key === "f2" ? Math.ceil((2 * v.floors) / 3) : v.floors;
  return k >= v.floors ? null : k + 1; // masks for "keep k+1" = the volume up to floor k (+ a short stub)
};
export function stageRegion(r: Render, v: Volume, key: string): CutMasks {
  if (key === "dig") return masksFor(r, v.id, 1);
  if (key === "facade" || key === "done") return masksFor(r, v.id, null);
  return masksFor(r, v.id, frameKeep(v, key));
}

export async function buildConstruction(r: Render, v: Volume) {
  const s = useStore.getState(); const ids = { projectId: s.projectId, renderId: r.id, aspect: r.aspect };
  const { im, W, H } = await baseSize(r.url); const full = masksFor(r, v.id, null);
  const saveStage = (k: string, url: string) => saveCut(r.id, v.id, (c) => ({ ...c, stages: { ...(c.stages ?? {}), [k]: url } }));
  let plot = r.cuts?.[v.id]?.stages?.plot;
  if (!plot) {
    job(`${v.id}:plot`, "run");
    try {
      const c = newCanvas(W, H), x = c.getContext("2d")!; x.drawImage(im, 0, 0, W, H);
      tintThrough(x, maskCanvas(full.region, full.w, full.h, W, H, GROW), "#ff00ff", 1);
      plot = await post({ ...ids, op: "plot", tag: `${v.id}_build_plot`, images: [toJpeg(c)] }); saveStage("plot", plot); job(`${v.id}:plot`, null);
    } catch (e: any) { job(`${v.id}:plot`, "err"); useStore.getState().set({ error: String(e.message || e) }); return; }
  }
  const plotIm = await loadImage(plot);
  const have = useStore.getState().renders.find((x) => x.id === r.id)?.cuts?.[v.id]?.stages ?? {};
  const todo = ["dig", "f1", "f2", "f3", "facade"].filter((k) => !have[k] && !(k === "f2" && frameKeep(v, "f2") === frameKeep(v, "f1")));
  await Promise.all(todo.map(async (k) => {
    job(`${v.id}:${k}`, "run");
    try {
      let url: string;
      if (k === "facade") {
        const c = newCanvas(W, H); c.getContext("2d")!.drawImage(im, 0, 0, W, H);
        url = await post({ ...ids, op: "facade", tag: `${v.id}_build_${k}`, images: [toJpeg(c)] });
      } else {
        const m = stageRegion(r, v, k);
        const c = newCanvas(W, H), x = c.getContext("2d")!; x.drawImage(plotIm, 0, 0, W, H);
        tintThrough(x, maskCanvas(m.region, m.w, m.h, W, H, 2), "#00e5ff", 0.7);
        url = await post({ ...ids, op: k === "dig" ? "dig" : opFor(v, "frame"), tag: `${v.id}_build_${k}`, images: [toJpeg(c)] });
      }
      saveStage(k, url); job(`${v.id}:${k}`, null);
    } catch { job(`${v.id}:${k}`, "err"); }
  }));
}

/** Draws the current cutaway frame. Background always comes from the same plate; only the volume region changes. */
export async function drawCut(ctx: CanvasRenderingContext2D, r: Render, v0: Volume, mode: "lift" | "dollhouse" | "build", level: number, stage = 99) {
  const v = levelled(v0);
  const { im, W, H } = await baseSize(r.url);
  if (ctx.canvas.width !== W || ctx.canvas.height !== H) { ctx.canvas.width = W; ctx.canvas.height = H; }
  const cut = r.cuts?.[v.id]; const full = masksFor(r, v.id, null);
  if (mode === "build") {
    const st = cut?.stages ?? {}; const key = STAGES[Math.max(0, Math.min(STAGES.length - 1, stage))].key;
    if (!st.plot) { ctx.drawImage(im, 0, 0, W, H); return; }
    ctx.drawImage(await loadImage(st.plot), 0, 0, W, H);
    if (key === "plot") return;
    if (key === "done") { drawThrough(ctx, im, maskCanvas(full.region, full.w, full.h, W, H, GROW, 3)); return; }
    const m = stageRegion(r, v, key);
    if (st[key]) drawThrough(ctx, await loadImage(st[key]), maskCanvas(m.region, m.w, m.h, W, H, key === "facade" ? GROW : 6, 3));
    else tintThrough(ctx, maskCanvas(m.region, m.w, m.h, W, H, 2), "#00e5ff", 0.35);
    return;
  }
  if (mode === "dollhouse") {
    ctx.drawImage(im, 0, 0, W, H);
    if (cut?.dollhouse) drawThrough(ctx, await loadImage(cut.dollhouse), maskCanvas(full.region, full.w, full.h, W, H, GROW, 3));
    return;
  }
  if (!cut?.plate) { ctx.drawImage(im, 0, 0, W, H); return; }
  const plate = await loadImage(cut.plate);
  ctx.drawImage(plate, 0, 0, W, H);
  if (level >= v.floors) { drawThrough(ctx, im, maskCanvas(full.region, full.w, full.h, W, H, GROW, 3)); return; }
  if (level <= 1) return;
  const url = cut.floors[level]; const m = masksFor(r, v.id, level);
  if (url) drawThrough(ctx, await loadImage(url), maskCanvas(m.region, m.w, m.h, W, H, 6, 3));
  else { drawThrough(ctx, im, maskCanvas(m.region, m.w, m.h, W, H, 4, 2)); tintThrough(ctx, maskCanvas(m.exposed, m.w, m.h, W, H), "#ff9600", 0.45); }
}

export function CutawayTab() {
  const s = useStore();
  const r = s.renders.find((x) => x.id === s.viewing);
  const [playing, setPlaying] = useState(false);
  const dir = useRef(-1);
  const vols = r ? volumesOf(r) : [];
  const v0 = vols.find((x) => x.id === s.cut.volumeId && cuttable(x)) ?? null; const v = v0 ? levelled(v0) : null;
  useEffect(() => { const c = vols.filter(cuttable); if (r && !v && c.length) s.set({ cut: { ...s.cut, volumeId: [...c].sort((a, b) => heightOf(b) - heightOf(a))[0].id, level: 99 } }); }, [r?.id]);
  useEffect(() => {
    if (!playing || !v) return;
    const t = setInterval(() => {
      const c = useStore.getState().cut;
      if (c.mode === "build") { useStore.getState().set({ cut: { ...c, stage: (Math.min(c.stage, STAGES.length - 1) + 1) % STAGES.length } }); return; }
      let l = Math.min(c.level, v.floors) + dir.current;
      if (l < 1) { dir.current = 1; l = 2; } if (l > v.floors) { dir.current = -1; l = v.floors - 1; }
      useStore.getState().set({ cut: { ...c, level: l } });
    }, 650);
    return () => clearInterval(t);
  }, [playing, v?.id, s.cut.mode]);
  if (!r) return <p className="hint">Open a render from the roll under the viewport. Cutaways use the massing it was rendered from.</p>;
  if (!vols.length) return <p className="hint">Cutaways use the massing a render was made from; this image has none (an imported photo).</p>;
  if (s.cut.volumeId === SITE) return <SiteSection r={r} />;
  const cut = v ? r.cuts?.[v.id] : undefined;
  const lvl = v ? Math.min(s.cut.level, v.floors) : 1;
  const running = v ? Object.keys(s.jobs).filter((k) => k.startsWith(v.id + ":") && s.jobs[k] === "run") : [];
  const done = v && cut ? 1 + (cut.plate ? 1 : 0) + Object.keys(cut.floors).length : 0;
  return (
    <>
      {!r.volumes && <p className="hint warn">This render was made before the app stored its massing; using the current volumes. Re-render if they changed.</p>}
      <section>
        <div className="shead"><h3>Volume</h3><span className="mono">{v ? `${cutKind(v) === "floors" ? `${v.floors} fl` : `${cutKind(v)} · ${v.floors} slices`} · ${heightOf(v).toFixed(0)} m` : ""}</span></div>
        <div className="idchips">
          {vols.length > 1 && <button className={`idchip ${s.cut.volumeId === SITE ? "on" : ""}`} title="Every building, one after another" onClick={() => s.set({ cut: { ...s.cut, volumeId: SITE, mode: "build", stage: 0, show: true } })}><HardHat size={12} /> Whole site</button>}
          {vols.map((x) => (
            <button key={x.id} className={`idchip ${x.id === v?.id ? "on" : ""}`} disabled={!cuttable(x)} title={cuttable(x) ? "" : "Cutaways work on blocks with floors"} onClick={() => s.set({ cut: { ...s.cut, volumeId: x.id, level: 99 } })}>
              <span className="psw" style={{ background: css(x.idIndex) }} />{x.name}
            </button>
          ))}
        </div>
        <div className="seg">
          <button className={s.cut.mode === "lift" ? "on" : ""} onClick={() => s.set({ cut: { ...s.cut, mode: "lift" } })}>{v && cutKind(v) !== "floors" ? "Slice" : "Floor lift"}</button>
          <button className={s.cut.mode === "dollhouse" ? "on" : ""} disabled={!!v && cutKind(v) === "solid"} title={v && cutKind(v) === "solid" ? "Solid element: nothing inside — use Floor lift to see its solid section" : ""} onClick={() => s.set({ cut: { ...s.cut, mode: "dollhouse" } })}>Dollhouse</button>
          <button className={s.cut.mode === "build" ? "on" : ""} onClick={() => s.set({ cut: { ...s.cut, mode: "build" } })}>Construction</button>
        </div>
        <label className="toggle"><input type="checkbox" checked={s.cut.show} onChange={(e) => s.set({ cut: { ...s.cut, show: e.target.checked } })} /><span />Show cutaway in viewer</label>
      </section>
      {v && s.cut.mode === "lift" && (
        <section>
          <div className="shead"><h3>Floor lift</h3><span className="mono">{done}/{v.floors} levels</span></div>
          <p className="hint" style={{ margin: 0 }}>One background plate is made first (the building cut to its lowest floor), then every floor in parallel. Each frame only replaces this volume, so the background never changes.</p>
          <button className="pill wide" disabled={running.length > 0 || v.floors < 2 || done >= v.floors} onClick={() => buildLift(r, v)}>
            {running.length ? <><Loader2 size={15} className="spin" /> {running.some((k) => k.endsWith(":plate")) ? "Making the background plate…" : `Cutting ${running.length} floors…`}</> : <><Layers3 size={15} /> {done >= v.floors ? "All floors ready — press play" : cut?.plate ? "Fill missing floors" : `Build floor lift (${v.floors} levels)`}</>}
          </button>
          <div className="liftrow">
            <button className="roundbtn sm" onClick={() => setPlaying(!playing)} disabled={!cut?.plate}>{playing ? <Pause size={16} /> : <Play size={16} />}</button>
            <label className="slider"><span>{cutKind(v) === "floors" ? "Floors" : "Slices"}</span><input type="range" min={1} max={v.floors} step={1} value={lvl} onChange={(e) => s.set({ cut: { ...s.cut, level: +e.target.value } })} /><em className="mono">{lvl}/{v.floors}</em></label>
          </div>
          <div className="levels">
            {Array.from({ length: v.floors }, (_, i) => v.floors - i).map((k) => {
              const st = k === v.floors ? "ok" : k === 1 ? (cut?.plate ? "ok" : s.jobs[`${v.id}:plate`]) : cut?.floors[k] ? "ok" : s.jobs[`${v.id}:${k}`];
              return <button key={k} className={`lv ${lvl === k ? "on" : ""} ${st ?? ""}`} onClick={() => s.set({ cut: { ...s.cut, level: k } })}>{k}</button>;
            })}
          </div>
          {cut?.plate && <VideoBtn name={`${r.id}_${v.id}_floors`} n={v.floors} draw={(c, k) => drawCut(c, r, v0!, "lift", v.floors - k)} label="Save floors as video" />}
        </section>
      )}
      {v && s.cut.mode === "build" && (() => {
        const st = cut?.stages ?? {}; const si = Math.min(s.cut.stage, STAGES.length - 1);
        const runningB = Object.keys(s.jobs).filter((k) => k.startsWith(v.id + ":") && ["plot", "dig", "f1", "f2", "f3", "facade"].includes(k.split(":")[1]) && s.jobs[k] === "run");
        const ready = (k: string) => k === "done" ? !!st.plot : k === "f2" && frameKeep(v, "f2") === frameKeep(v, "f1") ? !!st.f1 : !!st[k];
        const nDone = STAGES.filter((x) => ready(x.key)).length;
        return (
          <section>
            <div className="shead"><h3>Construction</h3><span className="mono">{nDone}/{STAGES.length} stages</span></div>
            <p className="hint" style={{ margin: 0 }}>First the plot is cleared (one call), then foundations, the concrete frame at three heights and the facade are made in parallel. Only this volume changes between stages.</p>
            <button className="pill wide" disabled={runningB.length > 0 || nDone >= STAGES.length} onClick={() => buildConstruction(r, v)}>
              {runningB.length ? <><Loader2 size={15} className="spin" /> {runningB.some((k) => k.endsWith(":plot")) ? "Clearing the plot…" : `Building ${runningB.length} stages…`}</> : <><HardHat size={15} /> {nDone >= STAGES.length ? "All stages ready — press play" : st.plot ? "Make missing stages" : "Build construction timeline"}</>}
            </button>
            <div className="liftrow">
              <button className="roundbtn sm" onClick={() => setPlaying(!playing)} disabled={!st.plot}>{playing ? <Pause size={16} /> : <Play size={16} />}</button>
              <label className="slider"><span>Stage</span><input type="range" min={0} max={STAGES.length - 1} step={1} value={si} onChange={(e) => s.set({ cut: { ...s.cut, stage: +e.target.value } })} /><em className="mono">{si + 1}/{STAGES.length}</em></label>
            </div>
            <div className="stages">
              {STAGES.map((x, i) => {
                const stt = ready(x.key) ? "ok" : s.jobs[`${v.id}:${x.key}`];
                return <button key={x.key} className={`stg ${si === i ? "on" : ""} ${stt ?? ""}`} onClick={() => s.set({ cut: { ...s.cut, stage: i } })}><b>{i + 1}</b>{x.label}</button>;
              })}
            </div>
            {st.plot && <VideoBtn name={`${r.id}_${v.id}_construction`} n={STAGES.length} draw={(c, k) => drawCut(c, r, v0!, "build", 99, k)} />}
          </section>
        );
      })()}
      {v && s.cut.mode === "dollhouse" && (
        <section>
          <div className="shead"><h3>Dollhouse</h3></div>
          <p className="hint" style={{ margin: 0 }}>The walls facing the camera are cut away using a gray-box guide drawn from this volume, with a slab at every floor.</p>
          <button className="pill wide" disabled={!!s.jobs[`${v.id}:doll`] && s.jobs[`${v.id}:doll`] === "run"} onClick={() => buildDollhouse(r, v)}>
            {s.jobs[`${v.id}:doll`] === "run" ? <><Loader2 size={15} className="spin" /> Opening the building…</> : cut?.dollhouse ? <><RotateCcw size={15} /> Make another version</> : <><Box size={15} /> Open as dollhouse</>}
          </button>
          {cut?.dollhouse && <VideoBtn name={`${r.id}_${v.id}_dollhouse`} n={2} draw={(c, k) => drawCut(c, k ? r : { ...r, cuts: {} }, v0!, "dollhouse", 99)} />}
        </section>
      )}
    </>
  );
}

/* ---------- whole-site timelapse: every building, one after another (front to back) ---------- */
export const SITE = "__site";
/** Buildings of the site: volumes resting on another (pediment, dome) go up with their base. Nearest first. */
export function siteUnits(r: Render) {
  const vols = volumesOf(r); const riders = new Set<string>();
  for (const v of vols) for (const x of ridersOf(vols, v.id)) riders.add(x);
  const cam = r.camera.pos; const d = (v: Volume) => Math.hypot(v.x - cam[0], v.z - cam[2]);
  return vols.filter((v) => !riders.has(v.id)).map(levelled).sort((a, b) => d(a) - d(b));
}
const siteKey = (v: Volume) => `site:${v.id}`;
export function siteFrames(r: Render) {
  const out: { label: string; v?: Volume; k?: "rise" | "frame" | "facade" | "done" }[] = [{ label: "Empty site" }];
  for (const v of siteUnits(r)) {
    if (cutKind(v) === "floors" && v.floors >= 3) out.push({ label: `${v.name} ⅓`, v, k: "rise" });
    out.push({ label: `${v.name} frame`, v, k: "frame" }, { label: `${v.name} facade`, v, k: "facade" }, { label: `${v.name} done`, v, k: "done" });
  }
  return out;
}
export const siteReady = (r: Render) => !!r.cuts?.[SITE]?.stages?.plot;
export function siteCalls(r: Render) { const f = siteFrames(r); return 1 + f.filter((x) => x.k && x.k !== "done").length; }
const riseRegion = (r: Render, v: Volume) => masksFor(r, v.id, frameKeep(v, "f1"));

export async function buildSite(r: Render) {
  const s = useStore.getState(); const ids = { projectId: s.projectId, renderId: r.id, aspect: r.aspect };
  const { im, W, H } = await baseSize(r.url); const units = siteUnits(r);
  let plot = r.cuts?.[SITE]?.stages?.plot;
  if (!plot) {
    job("site:plot", "run");
    try {
      const c = newCanvas(W, H), x = c.getContext("2d")!; x.drawImage(im, 0, 0, W, H);
      for (const v of units) { const m = masksFor(r, v.id, null); tintThrough(x, maskCanvas(m.region, m.w, m.h, W, H, GROW), "#ff00ff", 1); }
      plot = await post({ ...ids, op: "plot", tag: "site_plot", images: [toJpeg(c)] });
      saveCut(r.id, SITE, (c) => ({ ...c, stages: { ...(c.stages ?? {}), plot: plot! } })); job("site:plot", null);
    } catch (e: any) { job("site:plot", "err"); useStore.getState().set({ error: String(e.message || e) }); return; }
  }
  const plotIm = await loadImage(plot);
  const cur = () => useStore.getState().renders.find((x) => x.id === r.id)!;
  const todo = siteFrames(r).filter((f) => f.v && f.k !== "done" && !cur().cuts?.[siteKey(f.v)]?.stages?.[f.k!]);
  await Promise.all(todo.map(async (f) => {
    const v = f.v!, k = f.k!; const key = `site:${v.id}:${k}`; job(key, "run");
    try {
      let url = k === "facade" ? cur().cuts?.[v.id]?.stages?.facade : undefined; // the single-building scaffolding works for the site too
      if (!url && k === "facade") { const c = newCanvas(W, H); c.getContext("2d")!.drawImage(im, 0, 0, W, H); url = await post({ ...ids, op: "facade", tag: `site_${v.id}_facade`, images: [toJpeg(c)] }); }
      if (!url) {
        const m = k === "rise" ? riseRegion(r, v) : masksFor(r, v.id, null);
        const c = newCanvas(W, H), x = c.getContext("2d")!; x.drawImage(plotIm, 0, 0, W, H);
        tintThrough(x, maskCanvas(m.region, m.w, m.h, W, H, 2), "#00e5ff", 0.7);
        url = await post({ ...ids, op: opFor(v, "frame"), tag: `site_${v.id}_${k}`, images: [toJpeg(c)] });
      }
      saveCut(r.id, siteKey(v), (c) => ({ ...c, stages: { ...(c.stages ?? {}), [k]: url! } })); job(key, null);
    } catch { job(key, "err"); }
  }));
}

/** One frame of the site timelapse: empty site, finished buildings so far, the current one at its stage. */
export async function drawSite(ctx: CanvasRenderingContext2D, r: Render, step: number) {
  const { im, W, H } = await baseSize(r.url);
  if (ctx.canvas.width !== W || ctx.canvas.height !== H) { ctx.canvas.width = W; ctx.canvas.height = H; }
  const plot = r.cuts?.[SITE]?.stages?.plot; if (!plot) { ctx.drawImage(im, 0, 0, W, H); return; }
  ctx.drawImage(await loadImage(plot), 0, 0, W, H);
  const frames = siteFrames(r); const f = frames[Math.max(0, Math.min(frames.length - 1, step))]; if (!f.v) return;
  const units = siteUnits(r); const i = units.findIndex((u) => u.id === f.v!.id);
  for (const u of units.slice(0, i)) { const m = masksFor(r, u.id, null); drawThrough(ctx, im, maskCanvas(m.region, m.w, m.h, W, H, GROW, 3)); }
  const v = f.v; const full = masksFor(r, v.id, null);
  if (f.k === "done") { drawThrough(ctx, im, maskCanvas(full.region, full.w, full.h, W, H, GROW, 3)); return; }
  const url = r.cuts?.[siteKey(v)]?.stages?.[f.k!]; const m = f.k === "rise" ? riseRegion(r, v) : full;
  if (url) drawThrough(ctx, await loadImage(url), maskCanvas(m.region, m.w, m.h, W, H, f.k === "facade" ? GROW : 6, 3));
  else tintThrough(ctx, maskCanvas(m.region, m.w, m.h, W, H, 2), "#00e5ff", 0.35);
}

function SiteSection({ r }: { r: Render }) {
  const s = useStore(); const [play, setPlay] = useState(false);
  const frames = siteFrames(r); const ready = siteReady(r);
  const running = Object.keys(s.jobs).filter((k) => k.startsWith("site:") && s.jobs[k] === "run");
  const missing = frames.filter((f) => f.v && f.k !== "done" && !r.cuts?.[`site:${f.v.id}`]?.stages?.[f.k!]).length;
  useEffect(() => { if (!play) return; const t = setInterval(() => { const c = useStore.getState().cut; useStore.getState().set({ cut: { ...c, stage: (Math.min(c.stage, frames.length - 1) + 1) % frames.length } }); }, 650); return () => clearInterval(t); }, [play, frames.length]);
  const st = Math.min(s.cut.stage, frames.length - 1);
  return (
    <>
      <section>
        <div className="shead"><h3>Whole site</h3><span className="mono">{siteUnits(r).length} buildings · {frames.length} steps</span></div>
        <div className="idchips">
          <button className="idchip on"><HardHat size={12} /> Whole site</button>
          {volumesOf(r).map((x) => <button key={x.id} className="idchip" onClick={() => s.set({ cut: { ...s.cut, volumeId: x.id, level: 99, stage: 99 } })}><span className="psw" style={{ background: css(x.idIndex) }} />{x.name}</button>)}
        </div>
        <p className="hint" style={{ margin: 0 }}>One empty site for everything, then the buildings go up one after another, nearest first, so nothing missing is ever seen through a finished one. Volumes that rest on another (a pediment, a dome) go up with their base.</p>
        <button className="pill wide" disabled={running.length > 0 || (ready && !missing)} onClick={() => buildSite(r)}>
          {running.length ? <><Loader2 size={15} className="spin" /> {running.includes("site:plot") ? "Clearing the site…" : `Building ${running.length} steps…`}</> : <><HardHat size={15} /> {!ready ? `Build whole-site timelapse (${siteCalls(r)} calls)` : missing ? `Fill ${missing} missing steps` : "Whole site ready — press play"}</>}
        </button>
        <div className="liftrow">
          <button className="roundbtn sm" onClick={() => setPlay(!play)} disabled={!ready}>{play ? <Pause size={16} /> : <Play size={16} />}</button>
          <label className="slider"><span>Step</span><input type="range" min={0} max={frames.length - 1} step={1} value={st} onChange={(e) => { setPlay(false); s.set({ cut: { ...s.cut, stage: +e.target.value } }); }} /><em className="mono">{st + 1}/{frames.length}</em></label>
        </div>
        <p className="hint" style={{ margin: 0 }}><b>{frames[st].label}</b></p>
        {ready && <VideoBtn name={`${r.id}_whole_site`} n={frames.length} draw={(c, k) => drawSite(c, r, k)} />}
        <label className="toggle"><input type="checkbox" checked={s.cut.show} onChange={(e) => s.set({ cut: { ...s.cut, show: e.target.checked } })} /><span />Show cutaway in viewer</label>
      </section>
    </>
  );
}
