/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { RenovateOverlay } from "./components/RenovateTab";
import { safeGetSession, safeSetSession } from "./lib/localStore";
import { MotionView } from "./components/MotionTab";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Download, Loader2, Box, Columns2, Layers } from "lucide-react";
import { type Render, useStore, loadProject, type CameraPose } from "./store";
import { Viewport } from "./components/Viewport";
import { SidePanel, generateRender } from "./components/GeneratePanel";
import { Rail } from "./components/Rail";
import { FilmRoll } from "./components/History";
import { gateRect } from "./lib/capture";
import { getPose, setPose } from "./lib/view";
import { STYLES, SETTINGS, LIGHTS, WEATHERS, SEASONS } from "../shared/presets";
import { LayerView } from "./components/LayerView";
import { loadSiteFile, saveCamera } from "./lib/site";
import { placeAt, placeFrontAt, horizonV, setHorizonV } from "./lib/automatch";
import { AppSwitch, bring, goPlay } from "./switch";
import { JobsChip, JobProgress } from "./components/Jobs";
import { ProjectMenu } from "./components/Projects";
import { DayNightView } from "./components/DayNight";
import { SettingsDialog } from "./components/Settings";
import type { Tab } from "./store";

function useStatus() {
  const [st, setSt] = useState<any>(null);
  useEffect(() => {
    const get = () => fetch("/api/status").then((r) => r.json()).then(setSt).catch(() => setSt({ error: true }));
    get(); window.addEventListener("abe-status", get); return () => window.removeEventListener("abe-status", get);
  }, []);
  return st;
}

function useKeys() {
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) {
        if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); generateRender(); }
        return;
      }
      const s = useStore.getState(); const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && key === "z") { e.preventDefault(); e.shiftKey ? s.redo() : s.undo(); return; }
      if ((e.ctrlKey || e.metaKey) && key === "y") { e.preventDefault(); s.redo(); return; }
      if ((e.ctrlKey || e.metaKey) && key === "d") { e.preventDefault(); s.duplicate(); return; }
      if ((e.ctrlKey || e.metaKey) && key === "enter") { e.preventDefault(); generateRender(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (key === "q") s.set({ tool: "select" });
      else if (key === "w") s.set({ tool: "move" });
      else if (key === "e") s.set({ tool: "rotate" });
      else if (key === "r") s.set({ tool: "scale" });
      else if (key === "delete" || key === "backspace") s.remove();
      else if (key === "a" && e.shiftKey) s.add();
      else if (key === "l") s.set({ camLock: !s.camLock });
      else if (key === "c") saveCamera();
      else if (key === "escape") s.set(s.viewing ? { viewing: null } : { selected: null });
    };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, []);
}

/** While a render is shown, put the camera exactly where it was rendered from (fov adjusted to this window). */
export function useViewingCamera(size: { w: number; h: number }) {
  const { viewing, renders } = useStore();
  const saved = useRef<CameraPose | null>(null);
  useLayoutEffect(() => {
    const r = renders.find((x) => x.id === viewing);
    if (!r) { if (saved.current) { setPose(saved.current); saved.current = null; } return; }
    if (!saved.current) saved.current = getPose();
    const g = gateRect(size.w, size.h, r.aspect);
    const fov = (2 * Math.atan(Math.tan((r.capFov * Math.PI) / 360) * (size.h / g.h)) * 180) / Math.PI;
    setPose({ ...r.camera, fov });
  }, [viewing, size.w, size.h]);
}

export function SiteUnderlay({ size }: { size: { w: number; h: number } }) {
  const s = useStore();
  const r = s.viewing ? s.renders.find((x) => x.id === s.viewing) : null;
  if (r?.site && s.site?.show) { // a site render: keep its photo under the boxes, so the wipe compares photo + massing with the result
    const g = gateRect(size.w, size.h, r.aspect);
    return <img className="siteimg" src={r.site} style={{ left: g.x, top: g.y, width: g.w, height: g.h }} draggable={false} />;
  }
  if (!s.site?.show || s.viewing) return null;
  const g = gateRect(size.w, size.h, s.aspect);
  return <img className="siteimg" src={s.site.url} style={{ left: g.x, top: g.y, width: g.w, height: g.h, opacity: s.site.opacity }} draggable={false} />;
}

export function MatchOverlay({ size }: { size: { w: number; h: number } }) {
  const s = useStore(); const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 250); return () => clearInterval(t); }, []);
  if (!s.site?.show || s.viewing || !s.match) return null;
  const g = gateRect(size.w, size.h, s.aspect); const m = s.match.solve; const hv = horizonV();
  const cols = ["#ff4d4d", "#3ccf5a", "#3d7bff"];
  const rel = (e: React.PointerEvent) => { const b = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect(); return { u: (e.clientX - b.left) / b.width, v: (e.clientY - b.top) / b.height }; };
  return (
    <div className="matchlayer" style={{ left: g.x, top: g.y, width: g.w, height: g.h }}>
      {s.match.showLines && (
        <svg viewBox={`0 0 ${m.W} ${m.H}`} preserveAspectRatio="none">
          {m.segments.map((l, i) => <line key={i} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} stroke={m.axisOf[i] >= 0 ? cols[m.axisOf[i]] : "rgba(255,255,255,.35)"} strokeWidth={m.W / 450} />)}
        </svg>
      )}
      {s.placing && <div className="placezone" onPointerDown={(e) => { const r = rel(e); (s.placeFront ? placeFrontAt : placeAt)(r.u, r.v); }} title="Click the ground where the massing should stand" />}
      {hv !== null && hv > -0.2 && hv < 1.2 && !s.camLock && (
        <div className="horizon" style={{ top: `${hv * 100}%` }}
          onPointerDown={(e) => (e.target as HTMLElement).setPointerCapture(e.pointerId)}
          onPointerMove={(e) => { if (e.buttons & 1) { const b = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect(); setHorizonV((e.clientY - b.top) / b.height); } }}>
          <span>horizon</span>
        </div>
      )}
    </div>
  );
}

/** Variations made together: switch between them, keep one (the others leave the roll). */
function VariantStrip({ r }: { r: Render }) {
  const s = useStore(); if (!r.batch) return null;
  const sib = s.renders.filter((x) => x.batch === r.batch).sort((a, b) => a.created - b.created); if (sib.length < 2) return null;
  return (
    <div className="variants">
      <span className="lbl">{sib.length} options</span>
      {sib.map((x, i) => <button key={x.id} className={`th ${x.id === r.id ? "on" : ""}`} title={`Option ${i + 1}`} onClick={() => s.set({ viewing: x.id })}><img src={x.url} alt="" /></button>)}
      <button className="keep" onClick={() => useStore.setState((st) => ({ renders: st.renders.filter((x) => x.batch !== r.batch || x.id === r.id).map((x) => (x.id === r.id ? { ...x, batch: undefined } : x)) }))}>Keep this</button>
    </div>
  );
}

function wipeTo(e: React.PointerEvent) {
  const b = (e.currentTarget as HTMLElement).getBoundingClientRect();
  useStore.getState().set({ compare: Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)) });
}

export function Overlay({ size }: { size: { w: number; h: number } }) {
  const s = useStore();
  const r = s.renders.find((x) => x.id === s.viewing);
  const g = gateRect(size.w, size.h, r?.aspect ?? s.aspect);
  const style = { left: g.x, top: g.y, width: g.w, height: g.h };
  return (
    <div className="overlay">
      <div className={`gate ${r ? "viewing" : ""}`} style={style}>
        {!r && <span className="gtag mono">{s.aspect} · RENDER FRAME</span>}
        {r?.parentId && <img className="parentunder" src={s.renders.find((x) => x.id === r.parentId)?.url} alt="" draggable={false} />}
        {r && <LayerView r={r} />}
        {r && s.tab === "Renovate" && (s.lab === null || s.lab === "materials") && <RenovateOverlay r={r} />}
        {r && <VariantStrip r={r} />}
        {r && s.tab === "Motion" && <MotionView r={r} />}
        {r && <DayNightView r={r} />}
        {r && s.tab !== "Layers" && s.tab !== "Cutaway" && s.tab !== "Motion" && !(s.tab === "Renovate" && (s.lab === null || s.lab === "materials") && (r.parts || s.reno.picking)) && !(r.photo && !r.parentId) && <div className="wipezone" title="Drag to compare with the boxes"
          onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); wipeTo(e); }}
          onPointerMove={(e) => { if (e.buttons & 1) wipeTo(e); }} />}
        {r && s.compare < 1 && <div className="wipe" style={{ left: `${s.compare * 100}%` }} />}
        {s.safeFrame && s.lab === null && <><div className="safe action" /><div className="safe title" /><div className="safe-x" /></>}
        {s.busy && <div className="busy"><Loader2 className="spin" size={18} /> {s.busy}</div>}
        {s.generating && <div className="busy"><Loader2 className="spin" size={18} /> Rendering with Nano Banana 3…</div>}
      </div>
    </div>
  );
}


function ControlBar() {
  const s = useStore();
  const r = s.renders.find((x) => x.id === s.viewing);
  const total = s.volumes.reduce((a, v) => a + v.w * v.d * v.floors, 0);
  return (
    <div className="ctrlbar card">
      {r ? (
        <>
          <button className="roundbtn" title="Back to 3D (Esc)" onClick={() => s.set({ viewing: null })}><Box size={19} /></button>
          <div className="cb-mid">
            <div className="mono cb-read">{STYLES.find((p) => p.id === r.styleId)?.name} · {r.site ? "Site photo" : SETTINGS.find((p) => p.id === r.settingId)?.name}{r.site && r.matchPhoto !== false ? " · photo light" : <>{" · "}{LIGHTS.find((p) => p.id === r.lightId)?.name}</>}{!(r.site && r.matchPhoto !== false) && r.weatherId ? ` · ${WEATHERS.find((p) => p.id === r.weatherId)?.name}` : ""}{!(r.site && r.matchPhoto !== false) && r.seasonId ? ` · ${SEASONS.find((p) => p.id === r.seasonId)?.name}` : ""}<span>{(r.ms / 1000).toFixed(0)} s</span></div>
            <div className="cb-sliders">
              <label className="slider"><span>Wipe</span><input type="range" min={0} max={1} step={0.001} value={s.compare} onChange={(e) => s.set({ compare: +e.target.value })} /><em className="mono">{Math.round(s.compare * 100)}%</em></label>
              <label className="slider"><span>Boxes</span><input type="range" min={0} max={1} step={0.01} value={s.ghost} onChange={(e) => s.set({ ghost: +e.target.value })} /><em className="mono">{Math.round(s.ghost * 100)}%</em></label>
            </div>
          </div>
          <button className={`chip ${s.safeFrame ? "dark" : ""}`} title="Safe frame" onClick={() => s.set({ safeFrame: !s.safeFrame })}>Safe</button>
          <a className="chip" href={r.url} download={`${r.id}.jpg`}><Download size={15} /> Save</a>
          <button className="chip dark" onClick={() => s.set({ viewing: null })}><Box size={15} /> Back to 3D</button>
        </>
      ) : (
        <>
          <button className="roundbtn" title="Render (Ctrl+Enter)" onClick={generateRender} disabled={s.generating}>{s.generating ? <Loader2 size={19} className="spin" /> : <Layers size={19} />}</button>
          <div className="cb-mid">
            <div className="mono cb-read">{s.volumes.length} VOLUMES · {Math.round(total).toLocaleString()} M² · FRAME {s.aspect}{s.site?.show ? " · SITE PHOTO" : ""}<span>{s.tool.toUpperCase()}{s.camLock ? " · CAMERA LOCKED" : ""}</span></div>
            <div className="cb-hint">Alt + drag to orbit · W E R move / rotate / scale · Ctrl+Enter render</div>
          </div>
          <button className={`chip ${s.safeFrame ? "dark" : ""}`} title="Safe frame: action (93%) and title (90%) safe areas" onClick={() => s.set({ safeFrame: !s.safeFrame })}>Safe</button>
          <span className="chip"><Columns2 size={15} /> {s.aspect}</span>
          <span className="chip">{s.imageSize}</span>
        </>
      )}
    </div>
  );
}

/** Arriving from Play: bring the render (or the boxes) over and open the matching tab. */
async function takeFromPlay() {
  const q = new URLSearchParams(location.search); if (q.get("from") !== "play") return;
  const take = q.get("take") || "massing", tab = (q.get("tab") || "Style") as Tab;
  history.replaceState(null, "", "/?app=pro");
  const got = await bring("play", take); if (!got) return;
  const s = useStore.getState();
  if ("render" in got) {
    const r = got.render!;
    s.set({ viewing: r.id, tab, compare: 1, ghost: 0, aspect: r.aspect, selected: null,
      ...(r.volumes?.length ? { volumes: r.volumes.map((v) => ({ ...v })) } : {}),
      site: r.site ? { url: r.site, name: "site", w: 2000, h: 1333, opacity: 1, show: true } : s.site ? { ...s.site, show: false } : null,
      ...(q.get("vol") ? { cut: { ...s.cut, volumeId: q.get("vol"), mode: (q.get("mode") as any) || s.cut.mode, level: 99, stage: 99, show: true } } : {}) });
  } else {
    s.set({ volumes: got.volumes, aspect: got.aspect ?? s.aspect, styleId: got.styleId ?? s.styleId, viewing: null, tab: "Massing", site: got.site ?? null });
    if (got.lastPose) setTimeout(() => { setPose(got.lastPose); useStore.getState().set({ lastPose: got.lastPose }); }, 400);
  }
}

/** First visit: choose how to start. */
function StartChooser({ onPro }: { onPro: () => void }) {
  return (
    <div className="chooser">
      <div className="chooser-in">
        <div className="wordmark"><span className="mark"><i /><i /><i /></span>Architectural Build Engine</div>
        <p>Gray boxes and photos to photoreal architecture with Nano Banana 3. How do you want to start?</p>
        <div className="chooser-row">
          <a className="choice" href="/lab/" onClick={() => safeSetSession("abe_app", "play")}>
            <b>Play</b><span>Eight simple modes, almost no buttons. Each one opens on a working example.</span>
          </a>
          <button className="choice dark" onClick={onPro}>
            <b>Pro</b><span>The full engine: massing, cameras, layers, cutaways, motion, renovation.</span>
          </button>
        </div>
        <em>You can switch any time with the Play / Pro toggle at the top; what you're working on comes with you.</em>
      </div>
    </div>
  );
}

export default function App() {
  const status = useStatus();
  const loaded = useStore((s) => s.loaded); const projectId = useStore((s) => s.projectId);
  const wrap = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 1, h: 1 });
  useEffect(() => { loadProject().then(takeFromPlay).catch(() => {}); }, []);
  const [chooser, setChooser] = useState(() => { const q = new URLSearchParams(location.search); return !q.has("app") && !q.has("take") && !safeGetSession("abe_app"); });
  useKeys();
  useEffect(() => {
    const el = wrap.current!; const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el); return () => ro.disconnect();
  }, []);
  useViewingCamera(size);
  return (
    <div className="app">
      <Rail />
      <main className="main card">
        <header className="head">
          <div className="headleft"><div className="wordmark"><span className="mark"><i /><i /><i /></span>Architectural Build Engine <em className="appname">Pro</em></div><ProjectMenu /></div>
          <div className="headright"><JobsChip /><AppSwitch current="pro" onPick={goPlay} /><div className={`status ${status?.error ? "bad" : "ok"}`} title={status?.error ? "Server unreachable" : `Model ${status?.model || "gemini-nano-banana-3"} · click for Settings`} onClick={() => useStore.getState().set({ settingsOpen: true })}>
            <span className="led" /><span className="stxt">{status?.error ? "Offline" : (status?.modelLabel || "Nano Banana 3")}</span>
          </div></div>
        </header>
        <div className="stage" ref={wrap} onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f && f.type.startsWith("image/")) loadSiteFile(f).catch((er) => useStore.getState().set({ error: String(er.message || er) })); }}>
          <SiteUnderlay size={size} />
          {loaded && <Viewport />}
          <Overlay size={size} />
          <MatchOverlay size={size} />
          <JobProgress project={projectId} />
        </div>
        <ControlBar />
        <FilmRoll />
      </main>
      <SidePanel />
      <SettingsDialog />
      {chooser && <StartChooser onPro={() => { safeSetSession("abe_app", "pro"); setChooser(false); }} />}
    </div>
  );
}
