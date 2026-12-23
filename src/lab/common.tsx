/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Build Engine Lab: shared shell, stage, examples strip and small controls.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { safeGetLocal, safeSetLocal } from "../lib/localStore";
import { ArrowLeft, Loader2, Plus, X, Sparkles, ArrowRightLeft, Film, Settings as SettingsIcon } from "lucide-react";
import { AppSwitch, goPro } from "../switch";
import { useJobs } from "../lib/jobs";
import { JobProgress } from "../components/Jobs";
import { useStore, type Render, type Volume } from "../store";
import { Viewport } from "../components/Viewport";
import { Overlay, SiteUnderlay, MatchOverlay } from "../App";
import { gateRect } from "../lib/capture";
import { setPose } from "../lib/view";

/* ---------- curated examples (copied into the Lab project; files stay in the main project) ---------- */
export const EX = {
  tower: "r_mx3elo7h", neo: "r_mx4cku0v", moorish: "r_mx4cw9gb", lot: "r_mx44xzu1",
  interior: "r_mx4il6sz2u", interiorReno: "r_mx4im889c0", ruin: "r_mx4iqabnvb", ruinReno: "r_mx4iqetkf2",
  yard: "r_mx4irk85d0", yardReno: "r_mx4iskombt", calle: "r_mx3rrtud57", calleReno: "r_mx3rtroqid",
  styles: ["r_mx4d5j3s", "r_mx4d674v", "r_mx4d7aqv", "r_mx4d8kgw", "r_mx4d9ufq", "r_mx4db49l", "r_mx4dbqlm", "r_mx4dcrn1"],
};
/** User-created renders in Play are stored inline as data URLs (or legacy /files/lab/). */
const isUserRender = (r: Render) => r.url.startsWith("data:") || r.url.startsWith("/files/lab/");
/** What you made in each mode (its history strip): anything new created while you're in that mode. */
useStore.subscribe((st, prev) => {
  if (!st.lab || st.lab === "home" || st.renders === prev.renders || st.renders.length <= prev.renders.length) return;
  const had = new Set(prev.renders.map((r) => r.id));
  const fresh = st.renders.filter((r) => !had.has(r.id) && isUserRender(r)).map((r) => r.id);
  if (fresh.length) useStore.setState({ labMade: { ...st.labMade, [st.lab]: [...fresh, ...(st.labMade[st.lab] ?? []).filter((x) => !fresh.includes(x))].slice(0, 12) } });
});
export const rid = (id: string) => useStore.getState().renders.find((x) => x.id === id);
/** Things you made in the Lab (examples live in the main project's folder, yours are stored locally). */
export const yours = (pred: (r: Render) => boolean) => useStore.getState().renders.filter((r) => isUserRender(r) && pred(r)).slice(0, 4);

/** Reset everything a Lab could have changed, then apply the Lab's own state. */
export function enterLab(lab: string, patch: Record<string, any> = {}) {
  const s = useStore.getState();
  s.set({ lab, editExtra: "", viewing: null, compare: 1, ghost: 0, renoStage: null, variations: 1, busy: null, error: null, placing: false, match: null, selected: null,
    tool: "move", reno: { parts: [], view: "image", target: [], picking: false }, cut: { volumeId: null, mode: "lift", level: 99, stage: 99, show: true },
    motion: { ...s.motion, playing: true, seq: [], source: "render" }, ...patch } as any);
}
export const copyVols = (vs: Volume[]) => vs.map((v) => ({ ...v }));

/* ---------- shell ---------- */
export const MODES: { id: string; name: string; fits: (r: Render) => boolean }[] = [
  { id: "reality", name: "3D to Reality", fits: (r) => !!r.volumes?.length && !r.site },
  { id: "lot", name: "Build on My Lot", fits: (r) => !!r.site },
  { id: "inside", name: "Inside the Building", fits: (r) => !!r.volumes?.length },
  { id: "room", name: "Renovation", fits: () => true },
  { id: "materials", name: "Material Swap", fits: () => true },
  { id: "light", name: "Day to Night", fits: () => true },
  { id: "move", name: "Living Photo", fits: () => true },
  { id: "styles", name: "Style Shuffle", fits: (r) => !!r.volumes?.length && !r.site },
];
/** Send an image (or model) to another mode. */
export function useIn(mode: string, id: string) {
  const s = useStore.getState(); s.set({ handoff: { lab: mode, id } });
  if (s.lab === mode) s.set({ labKey: s.labKey + 1 }); // same mode: restart it with the new image
  else location.hash = `#/${mode}`;
}
/** The mode's start: what another mode (or Pro) handed over, if anything. */
export function takeHandoff(lab: string) { const h = useStore.getState().handoff; if (h && h.lab === lab) { useStore.getState().set({ handoff: null }); return h.id; } return null; }
export const usePrompt = (lab: string) => useStore((s) => s.labPrompt[lab] ?? "");

export interface Spark { placeholder: string; go?: { label: string; run: (text: string) => void; disabled?: boolean } }
export function LabShell({ title, tag, examples, children, dock, current, spark, pro, coach }: { title: string; tag: string; examples?: ReactNode; children: ReactNode; dock: ReactNode; current?: string | null; spark?: Spark; pro?: Record<string, string>; coach?: string }) {
  const lab = useStore((s) => s.lab) ?? "home";
  const r = useStore((s) => (current ? s.renders.find((x) => x.id === current) : undefined));
  const targets = r ? MODES.filter((m) => m.id !== lab && m.fits(r)) : [];
  // remember what each mode is showing, so other modes can bring it in ("Use from")
  useEffect(() => { if (current && lab !== "home") useStore.setState((st) => (st.labLast[lab] === current ? {} : { labLast: { ...st.labLast, [lab]: current } })); }, [current, lab]);
  const sources = useSources(lab);
  return (
    <div className="lab">
      <header className="lab-top">
        <a className="lab-back" href="#/" title="All modes"><ArrowLeft size={18} /></a>
        <div className="lab-title"><em className="brand">Architectural Build Engine Play</em><h1>{title}</h1><span>{tag}</span></div>
        <div className="lab-ex">{examples}</div>
        <AppSwitch current="play" onPick={() => goPro(lab, current ?? null, pro)} />
        <button className="lab-gear" title="Settings: model & render quality" onClick={() => useStore.getState().set({ settingsOpen: true })}><SettingsIcon size={17} /></button>
      </header>
      <div className="lab-body">{children}</div>
      <div className="lab-dock">{dock}{(spark || targets.length > 0 || sources.length > 0) && <span className="dsep" />}{spark && <PromptSpark lab={lab} spark={spark} />}{(targets.length > 0 || sources.length > 0) && <MoveMenu lab={lab} targets={targets} id={r?.id} sources={sources} />}</div>
      {coach && <Coach lab={lab} text={coach} />}
      <Toast />
    </div>
  );
}

/** The Nano Banana spark: a prompt box that adds your own words to whatever this mode makes. */
function PromptSpark({ lab, spark }: { lab: string; spark: Spark }) {
  const text = usePrompt(lab); const [open, setOpen] = useState(false);
  const set = (t: string) => useStore.setState((s) => ({ labPrompt: { ...s.labPrompt, [lab]: t } }));
  return (
    <div className="pop-wrap">
      <button className={`spark ${text.trim() ? "has" : ""} ${open ? "open" : ""}`} title="Your own prompt" onClick={() => setOpen(!open)}><Sparkles size={18} /></button>
      {open && (
        <div className="pop prompt-pop">
          <div className="pop-h"><Sparkles size={14} /> Your prompt <button className="pop-x" onClick={() => setOpen(false)}><X size={14} /></button></div>
          <textarea autoFocus rows={3} placeholder={spark.placeholder} value={text} onChange={(e) => set(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && spark.go) { spark.go.run(text); setOpen(false); } }} />
          <div className="pop-f">
            <span>{spark.go ? "Ctrl + Enter" : "Used the next time this mode makes something"}</span>
            {text && <button className="mini" onClick={() => set("")}>Clear</button>}
            {spark.go ? <button className="mini dark" disabled={!text.trim() || spark.go.disabled} onClick={() => { spark.go!.run(text); setOpen(false); }}>{spark.go.label}</button> : <button className="mini dark" onClick={() => setOpen(false)}>Done</button>}
          </div>
        </div>
      )}
    </div>
  );
}

/** What 3D to Reality and Build on My Lot have right now, plus your recent results there, that fit this mode. */
function useSources(lab: string) {
  const { labLast, renders } = useStore();
  const me = MODES.find((m) => m.id === lab); if (!me) return [];
  const out: { id: string; url: string; from: string }[] = [];
  const add = (id: string | undefined, from: string) => { const r = id && renders.find((x) => x.id === id); if (r && me.fits(r) && !out.some((o) => o.id === r.id) && r.id !== useStore.getState().viewing) out.push({ id: r.id, url: r.url, from }); };
  if (lab !== "reality") add(labLast.reality, "3D to Reality · now");
  if (lab !== "lot") add(labLast.lot, "Build on My Lot · now");
  for (const r of renders) {
    if (out.length >= 6) break;
    if (!isUserRender(r) || r.parentId) continue;
    if (r.site && lab !== "lot") add(r.id, "Build on My Lot");
    else if (r.volumes?.length && !r.site && lab !== "reality") add(r.id, "3D to Reality");
  }
  return out;
}
/** Move images between modes: send this one somewhere, or bring one in from 3D to Reality / Build on My Lot. */
function MoveMenu({ lab, targets, id, sources }: { lab: string; targets: typeof MODES; id?: string; sources: { id: string; url: string; from: string }[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="pop-wrap" onMouseLeave={() => setOpen(false)}>
      <button className="ico" data-tip="Use in / bring in" onClick={() => setOpen(!open)}><ArrowRightLeft size={18} /></button>
      {open && (
        <div className="pop move-pop">
          {targets.length > 0 && id && <><div className="pop-t">Use this image in</div>
            <div className="move-list">{targets.map((m) => <button key={m.id} onClick={() => { setOpen(false); useIn(m.id, id); }}>{m.name}</button>)}</div></>}
          {sources.length > 0 && <><div className="pop-t">Bring in from 3D to Reality / Build on My Lot</div>
            <div className="usefrom-grid">{sources.map((x) => <button key={x.id} onClick={() => { setOpen(false); useIn(lab, x.id); }}><img src={x.url} alt="" /><span>{x.from}</span></button>)}</div></>}
        </div>
      )}
    </div>
  );
}

/** First visit of a mode: one hint pointing at its main button. It sits above the whole dock (never over other buttons),
 *  stays inside the screen, and its arrow points at the button. */
function Coach({ lab, text }: { lab: string; text: string }) {
  const [pos, setPos] = useState<{ x: number; y: number; arrow: number } | null>(null);
  useEffect(() => {
    if (safeGetLocal(`abe_coach_${lab}`)) return;
    const place = () => {
      const b = document.querySelector(".lab-dock .big.dark")?.getBoundingClientRect(), d = document.querySelector(".lab-dock")?.getBoundingClientRect(); if (!b || !d) return;
      const bx = b.left + b.width / 2, half = Math.min(150, window.innerWidth / 2 - 12), x = Math.max(12 + half, Math.min(window.innerWidth - 12 - half, bx));
      setPos({ x, y: d.top, arrow: bx - x });
    };
    const t = setTimeout(place, 900);
    const done = () => { safeSetLocal(`abe_coach_${lab}`, "1"); setPos(null); };
    const t2 = setTimeout(done, 9000); window.addEventListener("pointerdown", done, { once: true }); window.addEventListener("resize", place);
    return () => { clearTimeout(t); clearTimeout(t2); window.removeEventListener("pointerdown", done); window.removeEventListener("resize", place); };
  }, [lab]);
  if (!pos) return null;
  return <div className="coach" style={{ left: pos.x, top: pos.y, ["--arrow" as any]: `${pos.arrow}px` }}>{text}</div>;
}

function Toast() {
  const { error, set, jobs, busy } = useStore();
  const running = Object.values(jobs).filter((v) => v === "run").length;
  return (
    <>
      {error && <div className="lab-err" onClick={() => set({ error: null })}>{error}<X size={14} /></div>}

    </>
  );
}

/** The stage: 3D viewport (optional) + the render / cutaway / motion overlay of the main app. */
export function Stage({ three = false, children, tap }: { three?: boolean; children?: ReactNode; tap?: (u: number, v: number) => void }) {
  const wrap = useRef<HTMLDivElement>(null); const [size, setSize] = useState({ w: 1, h: 1 });
  const loaded = useStore((s) => s.loaded);
  useEffect(() => { const el = wrap.current!; const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight })); ro.observe(el); return () => ro.disconnect(); }, []);
  useLabCamera(size, three);
  return (
    <div className={`stage lab-stage ${three ? "three" : ""}`} ref={wrap}>
      {three && <SiteUnderlay size={size} />}
      {three && loaded && <Viewport />}
      <Overlay size={size} />
      {three && <MatchOverlay size={size} />}
      <JobProgress project="lab" />
      {tap && <TapZone size={size} tap={tap} />}
      {children}
    </div>
  );
}
/** Viewing a render puts the 3D camera where it was rendered from, and leaves it there (so "edit the boxes" starts from the render's view). */
function useLabCamera(size: { w: number; h: number }, three: boolean) {
  const { viewing, renders } = useStore();
  useLayoutEffect(() => {
    if (!three) return; const r = renders.find((x) => x.id === viewing); if (!r || !r.volumes?.length) return;
    const t = setTimeout(() => poseFor(r, size), 30); return () => clearTimeout(t);
  }, [viewing, size.w, size.h, three]);
}
export function poseFor(r: Render, size: { w: number; h: number }) {
  const g = gateRect(size.w, size.h, r.aspect);
  const fov = (2 * Math.atan(Math.tan((r.capFov * Math.PI) / 360) * (size.h / g.h)) * 180) / Math.PI;
  const p = { ...r.camera, fov }; setPose(p); useStore.getState().set({ lastPose: p });
}

/** A plain image stage (no 3D, no wipe) for Labs that draw their own picture. */
export function ImageStage({ aspect, children }: { aspect: number; children: ReactNode }) {
  const wrap = useRef<HTMLDivElement>(null); const [size, setSize] = useState({ w: 1, h: 1 });
  useEffect(() => { const el = wrap.current!; const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight })); ro.observe(el); return () => ro.disconnect(); }, []);
  let w = size.w * 0.9, h = w / aspect; if (h > size.h * 0.9) { h = size.h * 0.9; w = h * aspect; }
  return <div className="stage lab-stage" ref={wrap}><div className="lab-frame" style={{ width: w, height: h }}>{children}</div></div>;
}

/* ---------- examples strip: 3 examples + what you made here ---------- */
export function Examples({ items, current, onPick, onOwn, ownLabel = "Your own", history = true }: { items: { id: string; url: string; label?: string }[]; current?: string | null; onPick: (id: string) => void; onOwn?: () => void; ownLabel?: string; history?: boolean }) {
  const { lab, labMade, renders } = useStore();
  const ex = items.slice(0, 3);
  const mine = history && lab ? (labMade[lab] ?? []).map((id) => renders.find((r) => r.id === id)).filter((r): r is Render => !!r && !ex.some((e) => e.id === r.id)).slice(0, 5) : [];
  return (
    <div className="exs">
      {ex.map((x) => <button key={x.id} className={`ex ${current === x.id ? "on" : ""}`} title={x.label ?? "Example"} onClick={() => onPick(x.id)}><img src={x.url} alt="" /></button>)}
      {mine.length > 0 && <><span className="exs-sep" title="What you made here" /><span className="exs-l">Yours</span>
        {mine.map((r) => <button key={r.id} className={`ex mine ${current === r.id ? "on" : ""}`} title={r.edit || "Made here"} onClick={() => onPick(r.id)}><img src={r.url} alt="" /></button>)}</>}
      {onOwn && <button className="ex own" onClick={onOwn}><Plus size={16} /><span>{ownLabel}</span></button>}
    </div>
  );
}

/* ---------- controls ---------- */
export function Big({ on, dark, wide, children, ...rest }: { on?: boolean; dark?: boolean; wide?: boolean; children: ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button className={`big ${on ? "on" : ""} ${dark ? "dark" : ""} ${wide ? "wide" : ""}`} {...rest}>{children}</button>;
}
export const Sep = () => <span className="dsep" />;
export function Tile({ on, swatch, img, label, onClick, dim }: { on?: boolean; swatch?: string; img?: string; label: string; onClick: () => void; dim?: boolean }) {
  return (
    <button className={`tile ${on ? "on" : ""} ${dim ? "dim" : ""}`} onClick={onClick} title={label}>
      <span className="tsw" style={img ? { backgroundImage: `url(${img})` } : { background: swatch }} /><em>{label}</em>
    </button>
  );
}
export function Scrub({ value, max, onChange, labels }: { value: number; max: number; onChange: (v: number) => void; labels?: string[] }) {
  return (
    <div className="scrub">
      <input type="range" min={0} max={max} step={labels ? 1 : 0.001} value={value} onChange={(e) => onChange(+e.target.value)} />
      {labels && (labels.length <= 5 || labels.every((l) => l.length <= 2)
        ? <div className="scrub-l">{labels.map((l, i) => <span key={i} className={Math.round(value) === i ? "on" : ""} onClick={() => onChange(i)}>{l}</span>)}</div>
        : <div className="scrub-l one"><span>{labels[0]}</span><b>{labels[Math.round(value)]}</b><span>{labels[labels.length - 1]}</span></div>)}
    </div>
  );
}
export function usePlay(on: boolean, step: () => void, ms = 900) {
  const ref = useRef(step); ref.current = step;
  useEffect(() => { if (!on) return; const t = setInterval(() => ref.current(), ms); return () => clearInterval(t); }, [on, ms]);
}
export const pickFile = () => new Promise<File | null>((ok) => { const i = document.createElement("input"); i.type = "file"; i.accept = "image/*"; i.onchange = () => ok(i.files?.[0] ?? null); i.click(); });
export const Busy = ({ text }: { text: string }) => <span className="busytxt"><Loader2 size={16} className="spin" /> {text}</span>;

/** Click anywhere in the render frame: (u, v) in 0..1. */
function TapZone({ size, tap }: { size: { w: number; h: number }; tap: (u: number, v: number) => void }) {
  const aspect = useStore((s) => s.aspect); const g = gateRect(size.w, size.h, aspect);
  return <div className="tapzone" style={{ left: g.x, top: g.y, width: g.w, height: g.h }}
    onPointerDown={(e) => { const b = e.currentTarget.getBoundingClientRect(); tap((e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height); }} />;
}

import { stepsVideo } from "../lib/stepsvideo";
export function SaveVideo({ name, n, draw, disabled }: { name: string; n: number; draw: (ctx: CanvasRenderingContext2D, k: number) => Promise<void>; disabled?: boolean }) {
  const [p, setP] = useState<number | null>(null);
  return <Big disabled={disabled || p !== null} title="Save as MP4" onClick={async () => { setP(0); try { await stepsVideo(name, n, draw, setP); } catch (e: any) { useStore.getState().set({ error: String(e.message || e) }); } finally { setP(null); } }}>
    {p !== null ? <><Loader2 size={16} className="spin" /> {Math.round(p * 100)}%</> : <><Film size={17} /> Video</>}
  </Big>;
}
