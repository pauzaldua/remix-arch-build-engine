/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// The eight Labs: each one a single, minimal piece of the Build Engine, opened on a working example.
import { useEffect, useMemo, useRef, useState } from "react";
import { UPLOAD_RIGHTS_DISCLAIMER } from "../components/Settings";
import { Sparkles, Box as BoxIcon, ArrowUp, ArrowDown, Trash2, Download, Play, Pause, Undo2, Eye, Hammer, Clapperboard, SunMoon, Wand2, CloudSun, MoveHorizontal , X } from "lucide-react";
import { useStore, heightOf, type Render, type Volume, type Shape } from "../store";
import { STYLES, RENO_SETS, MATERIALS, LIGHTS, aspectValue, type Scene } from "../../shared/presets";
import { generateRender } from "../components/GeneratePanel";
import { buildLift, buildDollhouse, buildConstruction, buildSite, drawCut, drawSite, siteFrames, siteUnits, siteReady, siteCalls, SITE, STAGES, volumesOf } from "../components/CutawayTab";
import { renovate, applyMaterial, importPhoto, findParts, buildRenoTimeline, useParts, partsFor, schemeOf, sceneOf, RENO_STAGES, drawReno } from "../components/RenovateTab";
import { prepareMotion, motionReady, record, addEvening, variantsOf, rootOf } from "../components/MotionTab";
import { MOVES } from "../lib/motion";
import { loadImage } from "../lib/layers";
import { looksOf as looksOfShared, camKey, isPlain, condName, missingLooks, COND_W, COND_SE, type Cond } from "../lib/looks";
import { levelled, cutKind } from "../lib/shapes";
import { loadSiteFile } from "../lib/site";
import { autoMatch, placeFrontAt } from "../lib/automatch";
import { getPose, setPose } from "../lib/view";
import { view } from "../lib/view";
import { LabShell, Stage, ImageStage, Examples, Big, Sep, Tile, Scrub, usePlay, pickFile, Busy, EX, rid, yours, enterLab, copyVols, poseFor, takeHandoff, usePrompt, SaveVideo } from "./common";

const uid = () => Math.random().toString(36).slice(2, 9);
const exItem = (id: string) => { const r = rid(id); return r ? [{ id, url: r.url, label: r.edit || STYLES.find((x) => x.id === r.styleId)?.name }] : []; };
const isRoot3D = (r: Render) => !r.parentId && !r.photo && !r.site && !!r.volumes?.length;
const STY8 = ["mediterranean", "brutalist", "neoclassical", "artdeco", "gothic", "masstimber", "solarpunk", "cyberpunk"];
/** 4 styles + "More" (all 24). The chosen one stays visible even when it's not in the first four. */
function StyleTiles({ ids = STY8 }: { ids?: string[] }) {
  const s = useStore(); const [more, setMore] = useState(false);
  const first = ids.slice(0, 4); const shown = first.includes(s.styleId) ? first : [...first.slice(0, 3), s.styleId];
  return (
    <div className="tiles pop-wrap" onMouseLeave={() => setMore(false)}>
      {shown.map((id) => { const p = STYLES.find((x) => x.id === id)!; return <Tile key={id} on={s.styleId === id} swatch={p.swatch} label={p.name} onClick={() => s.set({ styleId: id })} />; })}
      <Tile label="More" swatch="conic-gradient(#e9c46a,#e76f51,#8ab17d,#2a9d8f,#577590,#e9c46a)" onClick={() => setMore(!more)} />
      {more && <div className="pop styles-pop"><div className="tiles wrap">{STYLES.map((p) => <Tile key={p.id} on={s.styleId === p.id} swatch={p.swatch} label={p.name} onClick={() => { s.set({ styleId: p.id }); setMore(false); }} />)}</div></div>}
    </div>
  );
}
function SaveImg({ r }: { r?: Render }) { return r ? <a className="big" href={r.url} download={`${r.id}.jpg`}><Download size={17} /> Save</a> : null; }

/* =====================================================================================
   1. 3D to Reality — a few blocks, a style, one button
   ===================================================================================== */
const BLOCKS: { shape: Shape; label: string; p?: Partial<Volume> }[] = [
  { shape: "box", label: "Block" }, { shape: "box", label: "Tower", p: { floors: 12, w: 9, d: 9 } }, { shape: "dome", label: "Dome" },
  { shape: "cylinder", label: "Round" }, { shape: "arch", label: "Arch" }, { shape: "gable", label: "Pitched roof" }, { shape: "colonnade", label: "Columns" },
];
function addBlock(b: (typeof BLOCKS)[number]) {
  const s = useStore.getState(); s.add(b.shape);
  const v = useStore.getState().volumes.find((x) => x.id === useStore.getState().selected)!;
  const t = view.controls?.target; const n = s.volumes.length;
  s.update(v.id, { ...(b.p ?? {}), x: Math.round((t?.x ?? 0) + (n % 2 ? 1 : -1) * 6 * Math.ceil(n / 2)), z: Math.round(t?.z ?? 0) });
}
function BlockButtons() {
  const [more, setMore] = useState(false);
  return (
    <div className="pop-wrap" onMouseLeave={() => setMore(false)} style={{ display: "flex", gap: 8 }}>
      {BLOCKS.slice(0, 3).map((b) => <Big key={b.label} onClick={() => addBlock(b)}>{b.label}</Big>)}
      <Big onClick={() => setMore(!more)}>More…</Big>
      {more && <div className="pop blocks-pop">{BLOCKS.slice(3).map((b) => <button key={b.label} onClick={() => { addBlock(b); setMore(false); }}>{b.label}</button>)}</div>}
    </div>
  );
}
export function Reality() {
  const s = useStore();
  const [cur, setCur] = useState<string | null>(null);
  const load = (id: string) => { const r = rid(id); if (!r?.volumes) return; useStore.getState().set({ volumes: copyVols(r.volumes), styleId: r.styleId, aspect: r.aspect, viewing: id, compare: 1, selected: null }); setCur(id); };
  useEffect(() => {
    enterLab("reality", { tab: "Style", site: null, settingId: "plaza", lightId: "golden", weatherId: "clear", seasonId: "summer", extra: "", imageSize: "2K", gridOpacity: 1 });
    const h = takeHandoff("reality");
    if (h === "massing") { setCur(null); setTimeout(() => { const lp = useStore.getState().lastPose; if (lp) setPose(lp); }, 400); } // the boxes came from Pro
    else load(h && rid(h)?.volumes?.length ? h : EX.tower);
  }, []);
  const prompt = usePrompt("reality");
  const make = () => { useStore.getState().set({ extra: prompt }); generateRender(); };
  useEffect(() => { if (s.viewing && s.viewing !== cur && rid(s.viewing)?.volumes?.length) setCur(s.viewing); }, [s.viewing]);
  const r = s.renders.find((x) => x.id === s.viewing);
  const sel = s.volumes.find((v) => v.id === s.selected);
  const ex = [...exItem(EX.tower), ...exItem(EX.neo), ...exItem(EX.moorish)];
  return (
    <LabShell title="3D to Reality" tag={r ? "Drag across the image to compare with the boxes" : "Drag to orbit · click a block, drag its arrows to move it, the green one up to make it taller"} coach={r ? "Pick a style, then press here" : "Press here to make it real"} current={s.viewing}
      spark={{ placeholder: "Details: green roof terraces, red brick base, shops with awnings at street level…" }}
      examples={<Examples items={ex} current={cur} onPick={load} onOwn={() => { useStore.getState().set({ viewing: null, volumes: [{ id: uid(), name: "Block 1", x: 0, z: 0, w: 14, d: 12, floors: 5, floorH: 3.2, y0: 0, rot: 0, idIndex: 0 }], selected: null }); setCur(null); }} ownLabel="Start fresh" />}
      dock={<>
        {r ? <Big onClick={() => s.set({ viewing: null })}><BoxIcon size={17} /> Edit the boxes</Big> : <>
          <BlockButtons />
          {sel && <><Sep /><Big title="Remove this block" onClick={() => s.remove()}><Trash2 size={17} /></Big></>}
        </>}
        <Sep /><StyleTiles /><Sep />
        <Big dark onClick={make} disabled={s.generating || !s.volumes.length}><Sparkles size={17} /> {s.generating ? "Rendering…" : "Make it real"}</Big>
        {r && <SaveImg r={r} />}
      </>}>
      <Stage three />
    </LabShell>
  );
}

/* =====================================================================================
   2. Build on My Lot — photo of a site, auto camera, tap the ground, build
   ===================================================================================== */
const LOT_STY = ["mediterranean", "brutalist", "masstimber", "artdeco", "solarpunk", "biophilic"].filter((id) => STYLES.some((x) => x.id === id));
export function Lot() {
  const s = useStore();
  const [cur, setCur] = useState<string | null>(null);
  const load = (id: string) => {
    const r = rid(id); if (!r?.site) return;
    useStore.getState().set({ volumes: copyVols(r.volumes ?? []), styleId: r.styleId, aspect: r.aspect, viewing: id, compare: 1, match: null, placing: false,
      site: { url: r.site, name: "site", w: 2000, h: Math.round(2000 / aspectValue(r.aspect)), opacity: 1, show: true }, matchPhoto: true });
    setCur(id);
  };
  useEffect(() => { enterLab("lot", { tab: "Style", settingId: "plaza", lightId: "golden", weatherId: "clear", seasonId: "summer", extra: "", gridOpacity: 0.6 }); const h = takeHandoff("lot"); load(h && rid(h)?.site ? h : EX.lot); }, []);
  const prompt = usePrompt("lot");
  const make = () => { useStore.getState().set({ extra: prompt }); generateRender(); };
  const r = s.renders.find((x) => x.id === s.viewing);
  const v = s.volumes[0];
  const startEdit = () => s.set({ viewing: null, selected: null, placing: false });
  const own = async () => {
    const f = await pickFile(); if (!f) return;
    try {
      await loadSiteFile(f);
      useStore.getState().set({ volumes: [{ id: uid(), name: "Building", x: 0, z: 0, w: 15, d: 15, floors: 7, floorH: 3.1, y0: 0, rot: 0, idIndex: 0 }], selected: null, viewing: null });
      setCur(null); await new Promise((ok) => setTimeout(ok, 400)); await autoMatch(); useStore.getState().set({ placing: false });
    } catch (e: any) { useStore.getState().set({ error: String(e.message || e) }); }
  };
  const grow = (k: number) => v && s.update(v.id, { w: Math.max(4, v.w + k), d: Math.max(4, v.d + k) }, true);
  const ex = [...exItem(EX.lot)];
  return (
    <LabShell title="Build on My Lot" current={s.viewing} spark={{ placeholder: "Details: brick base with a bakery, timber balconies, a roof garden…" }} coach={r ? undefined : "Then press here"} tag={r ? "Drag across the image to see the photo + boxes" : "Tap the ground where the front of the building should be"}
      examples={<Examples items={ex} current={cur} onPick={load} onOwn={own} ownLabel="Your photo" />}
      dock={<>
        {r ? <Big onClick={startEdit}><MoveHorizontal size={17} /> Move it</Big> : v && <>
          <Big title="Taller" onClick={() => s.update(v.id, { floors: v.floors + 1 }, true)}><ArrowUp size={17} /> Taller</Big>
          <Big title="Lower" onClick={() => s.update(v.id, { floors: Math.max(1, v.floors - 1) }, true)}><ArrowDown size={17} /> Lower</Big>
          <Big onClick={() => grow(3)}>Wider</Big><Big onClick={() => grow(-3)}>Narrower</Big>
        </>}
        <Sep /><StyleTiles ids={LOT_STY} /><Sep />
        <Big dark onClick={make} disabled={s.generating || !s.volumes.length || !s.site}><Sparkles size={17} /> {s.generating ? "Building…" : "Build it here"}</Big>
        {r && <SaveImg r={r} />}
      </>}>
      <Stage three tap={!r && s.site && !s.generating ? (u, v) => { placeFront(u, v); if (s.match?.showLines) s.set({ match: { ...s.match, showLines: false } }); } : undefined} />
    </LabShell>
  );
}

const placeFront = placeFrontAt;

/* =====================================================================================
   3. Inside the Building — timelapse, floors, dollhouse: one button each, one scrubber
   ===================================================================================== */
type IMode = "build" | "lift" | "dollhouse";
const hasData = (r: Render, vid: string, m: IMode) => { if (vid === SITE) return m === "build" && siteReady(r); const c = r.cuts?.[vid]; return m === "build" ? !!c?.stages?.plot : m === "lift" ? !!c?.plate : !!c?.dollhouse; };
/** What a mode starts on: something that's already made; for a timelapse of a multi-building model, the whole site. */
function pickVol(r: Render, m: IMode): string | undefined {
  const vs = volumesOf(r).filter((v) => !(m === "dollhouse" && cutKind(v) === "solid"));
  if (m === "build" && siteReady(r)) return SITE;
  const has = vs.find((v) => hasData(r, v.id, m)); if (has) return has.id;
  if (m === "build" && siteUnits(r).length > 1) return SITE;
  return [...vs].sort((a, b) => heightOf(b) - heightOf(a))[0]?.id;
}
export function Inside() {
  const s = useStore();
  const [mode, setMode] = useState<IMode>("build"); const [play, setPlay] = useState(true);
  const r = s.renders.find((x) => x.id === s.viewing);
  const load = (id: string, m: IMode = mode) => { const x = rid(id); if (!x) return; useStore.getState().set({ viewing: id, cut: { volumeId: pickVol(x, m) ?? null, mode: m, level: 99, stage: m === "build" ? 0 : 99, show: true } }); setPlay(true); };
  useEffect(() => { enterLab("inside", { tab: "Cutaway" }); const h = takeHandoff("inside"); load(h && rid(h)?.volumes?.length ? h : EX.tower, "build"); }, []);
  const prompt = usePrompt("inside");
  const setM = (m: IMode) => { setMode(m); if (r) load(r.id, m); };
  const site = s.cut.volumeId === SITE;
  const v0 = r && !site ? volumesOf(r).find((x) => x.id === s.cut.volumeId) : undefined; const v = v0 ? levelled(v0) : undefined;
  const ready = !!(r && s.cut.volumeId && hasData(r, s.cut.volumeId, mode));
  const running = Object.keys(s.jobs).some((k) => (site ? k.startsWith("site:") : v && k.startsWith(v.id + ":")) && s.jobs[k] === "run");
  const frames = r && site ? siteFrames(r) : [];
  const nb = site ? frames.length : STAGES.length;
  usePlay(play && ready, () => { // plays on its own; tap pause to stop
    const c = useStore.getState().cut;
    if (mode === "build") s.set({ cut: { ...c, stage: c.stage >= nb - 1 ? 0 : c.stage + 1 } });
    else if (mode === "lift" && v) s.set({ cut: { ...c, level: Math.min(c.level, v.floors) <= 1 ? v.floors : Math.min(c.level, v.floors) - 1 } });
    else s.set({ cut: { ...c, show: !c.show } });
  }, mode === "build" ? (site ? 750 : 1000) : mode === "lift" ? 750 : 1500);
  const make = () => { if (!r) return; s.set({ editExtra: prompt }); setPlay(true); if (site) { buildSite(r); return; } if (v) (mode === "build" ? buildConstruction : mode === "lift" ? buildLift : buildDollhouse)(r, v); };
  const cand = r ? volumesOf(r).filter((x) => !(mode === "dollhouse" && cutKind(x) === "solid")) : [];
  const chips = [...(r && mode === "build" && siteUnits(r).length > 1 ? [{ id: SITE, name: "Whole site" }] : []), ...cand.filter((x) => r && hasData(r, x.id, mode)).map((x) => ({ id: x.id, name: x.name }))];
  const ex = [...exItem(EX.tower), ...exItem(EX.neo)];
  const what = mode === "build" ? (site ? "whole-site timelapse" : "timelapse") : mode === "lift" ? "floors" : "dollhouse";
  const video = r && ready && (mode === "build" ? { n: nb, draw: (c: CanvasRenderingContext2D, k: number) => site ? drawSite(c, r, k) : drawCut(c, r, v0!, "build", 99, k) }
    : mode === "lift" && v0 && v ? { n: v.floors, draw: (c: CanvasRenderingContext2D, k: number) => drawCut(c, r, v0, "lift", v.floors - k) }
    : v0 ? { n: 2, draw: (c: CanvasRenderingContext2D, k: number) => k ? drawCut(c, r, v0, "dollhouse", 99) : drawCut(c, { ...r, cuts: {} }, v0, "dollhouse", 99) } : null);
  return (
    <LabShell title="Inside the Building" current={r?.id} coach={ready ? undefined : "Press here to make it"} pro={{ vol: s.cut.volumeId ?? "", mode: s.cut.mode }}
      spark={{ placeholder: "Direction for what gets made: a yellow tower crane, a timber frame, warm furnished interiors…" }} tag={mode === "build" ? (site ? "Every building goes up, one after another" : "Construction timelapse: from empty plot to finished") : mode === "lift" ? "Lift the floors off one by one" : "Walls cut away, every floor furnished"}
      examples={<Examples items={ex} current={r?.id} onPick={(id) => load(id)} onOwn={() => { location.hash = "#/reality"; }} ownLabel="Make one" />}
      dock={<>
        <Big on={mode === "build"} onClick={() => setM("build")}><Hammer size={17} /> Timelapse</Big>
        <Big on={mode === "lift"} onClick={() => setM("lift")}>Floors</Big>
        <Big on={mode === "dollhouse"} onClick={() => setM("dollhouse")}>Dollhouse</Big>
        {chips.length > 1 && <><Sep />{chips.map((x) => <Big key={x.id} on={x.id === s.cut.volumeId} onClick={() => { s.set({ cut: { ...s.cut, volumeId: x.id, level: 99, stage: mode === "build" ? 0 : 99, show: true } }); setPlay(true); }}>{x.name}</Big>)}</>}
        <Sep />
        {!ready ? (running ? <Busy text={`Making the ${what}…`} /> : <Big dark onClick={make} disabled={!s.cut.volumeId}><Wand2 size={17} /> Make the {what}{site && r ? ` (${siteCalls(r)} steps)` : ""}</Big>) : <>
          <Big title={play ? "Pause" : "Play"} onClick={() => setPlay(!play)}>{play ? <Pause size={17} /> : <Play size={17} />}</Big>
          {mode === "build" && <Scrub value={Math.min(s.cut.stage, nb - 1)} max={nb - 1} onChange={(x) => { setPlay(false); s.set({ cut: { ...s.cut, stage: x } }); }} labels={site ? frames.map((f) => f.label) : STAGES.map((x) => x.label)} />}
          {mode === "lift" && v && <Scrub value={Math.min(s.cut.level, v.floors) - 1} max={v.floors - 1} onChange={(x) => { setPlay(false); s.set({ cut: { ...s.cut, level: x + 1 } }); }} labels={Array.from({ length: v.floors }, (_, i) => String(i + 1))} />}
          {mode === "dollhouse" && <Big on={s.cut.show} onClick={() => { setPlay(false); s.set({ cut: { ...s.cut, show: !s.cut.show } }); }}><Eye size={17} /> {s.cut.show ? "Cut open" : "Closed"}</Big>}
          {video && <SaveVideo name={`play_${r!.id}_${what.replace(/\W+/g, "_")}`} n={video.n} draw={video.draw} />}
        </>}
      </>}>
      <Stage />
    </LabShell>
  );
}

/* =====================================================================================
   4. Renovation — a photo, a few changes, one button, then watch the works
   ===================================================================================== */
const RENO6: Record<Scene, string[]> = { interior: ["stage", "floor", "paint", "light", "tidy", "kitchen"], building: ["insulate", "windows", "greenroof", "plants", "shop", "restore"], outdoor: ["clear", "paving", "planting", "pergola", "furniture", "lighting"] };
const RENO_DEF: Record<Scene, string[]> = { interior: ["stage", "floor", "paint", "light"], building: ["insulate", "windows", "greenroof"], outdoor: ["clear", "paving", "planting", "pergola"] };
function ScenePick({ onPick, onClose, title }: { onPick: (s: Scene) => void; onClose: () => void; title: string }) {
  return (
    <div className="lab-modal" onClick={onClose}>
      <div className="lab-sheet" onClick={(e) => e.stopPropagation()}>
        <h2>{title}</h2>
        <div className="sheetrow">
          {([["interior", "A room"], ["building", "A building"], ["outdoor", "A garden or yard"]] as const).map(([id, n]) => <Big key={id} onClick={() => onPick(id)}>{n}</Big>)}
        </div>
        <p style={{ margin: "12px 0 0", fontSize: 11, opacity: 0.72, lineHeight: 1.4 }}>{UPLOAD_RIGHTS_DISCLAIMER}</p>
        <button className="sheetx" onClick={onClose}><X size={16} /></button>
      </div>
    </div>
  );
}
export function Room() {
  const s = useStore();
  const [ask, setAsk] = useState(false); const [play, setPlay] = useState(false);
  const [items, setItems] = useState<Record<Scene, string[]>>(RENO_DEF);
  useEffect(() => { enterLab("room", { tab: "Renovate" }); const id = takeHandoff("room") ?? EX.interiorReno; useStore.getState().set({ viewing: id, compare: rid(id)?.edit?.startsWith("Renovated") ? 0.5 : 1 }); }, []);
  const prompt = usePrompt("room");
  const r = s.renders.find((x) => x.id === s.viewing);
  const reno = !!(r?.parentId && r.edit?.startsWith("Renovated"));
  const base = reno ? rid(r!.parentId!) : r; // a renovation's "before" is its parent; anything else is renovated itself
  const scene = base ? sceneOf(base) : "interior";
  const cur = items[scene];
  useEffect(() => { setPlay(false); }, [r?.id]);
  usePlay(play && !!r?.renoTl, () => { const st = useStore.getState(); st.set({ renoStage: ((st.renoStage ?? 0) + 1) % 4, compare: 1 }); }, 1200);
  const own = async (sc: Scene) => { setAsk(false); const f = await pickFile(); if (!f) return; await importPhoto(f, { tab: "Renovate", scene: sc }); };
  const go = () => base && renovate(base, { ids: cur, extra: prompt, intensity: 1, keep: false, styleId: "", target: [] }).then(() => useStore.getState().set({ compare: 0.5, renoStage: null }));
  const exIds = [EX.interiorReno, EX.ruinReno, EX.yardReno, EX.calleReno];
  const ex = [...exIds.flatMap(exItem)];
  const stage = s.renoStage;
  return (
    <LabShell title="Renovation" current={r?.id} coach={reno ? (r?.renoTl ? undefined : "Press here to see the works") : "Pick changes, then press here"} spark={{ placeholder: "Anything else: a reading nook by the window, a green kitchen, an olive tree…" }} tag={reno ? (stage !== null ? "The works, step by step" : "Drag across the image: before / after") : "Pick a few changes and renovate"}
      examples={<Examples items={ex} current={r?.id} onPick={(id) => s.set({ viewing: id, compare: rid(id)?.parentId ? 0.5 : 1, renoStage: null })} onOwn={() => setAsk(true)} ownLabel="Your photo" />}
      dock={<>
        {reno ? <>
          <Big onClick={() => s.set({ viewing: base!.id, compare: 1, renoStage: null })}><Undo2 size={17} /> Other changes</Big><Sep />
          {!r!.renoTl ? (s.busy ? <Busy text="Making the works…" /> : <Big dark onClick={() => buildRenoTimeline(r!).then(() => useStore.getState().set({ renoStage: 0, compare: 1 }))}><Hammer size={17} /> Show the works</Big>) : <>
            <Big onClick={() => { if (stage === null) s.set({ renoStage: 0, compare: 1 }); setPlay(!play); }}>{play ? <Pause size={17} /> : <Play size={17} />}</Big>
            <Scrub value={stage ?? 3} max={3} onChange={(x) => { setPlay(false); s.set({ renoStage: x, compare: 1 }); }} labels={RENO_STAGES} />
            {stage !== null && <Big onClick={() => { setPlay(false); s.set({ renoStage: null, compare: 0.5 }); }}>Before / after</Big>}
            <SaveVideo name={`play_${r!.id}_works`} n={4} draw={(c, k) => drawReno(c, r!, k)} />
          </>}
          <SaveImg r={r} />
        </> : base && <>
          {RENO6[scene].map((id) => { const x = RENO_SETS[scene].find((p) => p.id === id)!; return <Big key={id} on={cur.includes(id)} onClick={() => setItems({ ...items, [scene]: cur.includes(id) ? cur.filter((y) => y !== id) : [...cur, id] })}>{x.name}</Big>; })}
          <Sep />
          {s.busy ? <Busy text={s.busy} /> : <Big dark disabled={!cur.length && !prompt.trim()} onClick={go}><Wand2 size={17} /> Renovate</Big>}
        </>}
      </>}>
      <Stage />
      {ask && <ScenePick title="What's in your photo?" onPick={own} onClose={() => setAsk(false)} />}
    </LabShell>
  );
}

/* =====================================================================================
   5. Material Swap — tap parts, tap a material
   ===================================================================================== */
export function Materials() {
  const s = useStore();
  const [ask, setAsk] = useState(false); const [hold, setHold] = useState(false);
  useEffect(() => { enterLab("materials", { tab: "Renovate" }); useStore.getState().set({ viewing: takeHandoff("materials") ?? EX.tower }); }, []);
  const r = s.renders.find((x) => x.id === s.viewing);
  const pr = r ? partsFor(r) : undefined; const p = useParts(pr ? r : undefined);
  useEffect(() => { s.set({ compare: hold && r?.parentId ? 0 : 1 }); }, [hold, r?.id]);
  const scene = r ? sceneOf(r) : "building"; const sc = r ? schemeOf(r) : null;
  const sel = s.reno.parts;
  const mats = MATERIALS.filter((m) => !m.scenes || m.scenes.includes(scene)).slice(0, scene === "building" ? 12 : 10);
  const apply = (id: string, custom = "") => { if (r && p && sel.length) applyMaterial(r, p, sel, id, custom).then(() => useStore.getState().set({ compare: 1 })); };
  const own = async (sc2: Scene) => { setAsk(false); const f = await pickFile(); if (!f) return; const x = await importPhoto(f, { tab: "Renovate", scene: sc2 }); if (x) await findParts(x); };
  const ex = [...exItem(EX.tower), ...exItem(EX.calle)];
  return (
    <LabShell title="Material Swap" current={r?.id}
      spark={{ placeholder: "Describe a material: recycled blue glass tiles, whitewashed lime render…", go: { label: sel.length ? "Apply to the selection" : "Tap parts first", disabled: !sel.length || !p, run: (t) => apply("custom", t) } }} tag={!pr ? "Finding the parts of the image…" : sel.length ? `${sel.map((i) => sc!.names[i]).join(" + ")} — now tap a material` : "Tap parts of the image (walls, glass, roof…)"}
      examples={<Examples items={ex} current={r?.id} onPick={(id) => s.set({ viewing: id, reno: { ...s.reno, parts: [] } })} onOwn={() => setAsk(true)} ownLabel="Your photo" />}
      dock={<>
        {r && !pr && (s.busy ? <Busy text={s.busy} /> : <Big dark onClick={() => findParts(r)}><Wand2 size={17} /> Find the parts</Big>)}
        {pr && <>
          <div className="tiles">{mats.map((m) => <Tile key={m.id} swatch={m.swatch} label={m.name} dim={!sel.length} onClick={() => apply(m.id)} />)}</div>
          <Sep />
          {s.busy ? <Busy text="Swapping…" /> : <>
            {sel.length > 0 && <Big onClick={() => s.set({ reno: { ...s.reno, parts: [] } })}><X size={17} /> Clear</Big>}
            {r?.parentId && <><Big onPointerDown={() => setHold(true)} onPointerUp={() => setHold(false)} onPointerLeave={() => setHold(false)}><Eye size={17} /> Hold: before</Big>
              <Big onClick={() => s.set({ viewing: r.parentId!, reno: { ...s.reno, parts: [] } })}><Undo2 size={17} /> Undo</Big></>}
          </>}
          <SaveImg r={r} />
        </>}
      </>}>
      <Stage />
      {ask && <ScenePick title="What's in your photo?" onPick={own} onClose={() => setAsk(false)} />}
    </LabShell>
  );
}

/* =====================================================================================
   6. Day to Night — one image, one scrubber
   ===================================================================================== */
const looksOf = (root: Render, c?: Cond) => looksOfShared(root, useStore.getState().renders, c);
/** Weather + season for the whole day → night sequence: one small button, a popover with two rows of chips. */
function CondPop({ c, onPick }: { c: Cond; onPick: (c: Cond) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="pop-wrap" onMouseLeave={() => setOpen(false)}>
      <button className={`ico ${isPlain(c) ? "" : "lit"}`} data-tip={`Weather & season: ${condName(c)}`} onClick={() => setOpen(!open)}><CloudSun size={18} /></button>
      {open && (
        <div className="pop move-pop">
          <div className="pop-t">Weather</div>
          <div className="move-list">{COND_W.map(([id, nm]) => <button key={id} className={(c.w || "clear") === id ? "on" : ""} onClick={() => onPick({ ...c, w: id })}>{nm}</button>)}</div>
          <div className="pop-t">Season</div>
          <div className="move-list">{COND_SE.map(([id, nm]) => <button key={id} className={(c.se || "") === id ? "on" : ""} onClick={() => onPick({ ...c, se: id || undefined })}>{nm}</button>)}</div>
        </div>
      )}
    </div>
  );
}
export function Light() {
  const s = useStore();
  const [rootId, setRootId] = useState(() => useStore.getState().handoff?.lab === "light" ? useStore.getState().handoff!.id : EX.tower); const [t, setT] = useState(0); const [play, setPlay] = useState(false);
  useEffect(() => { enterLab("light", { tab: "Scene" }); takeHandoff("light"); }, []);
  const prompt = usePrompt("light");
  const root = s.renders.find((x) => x.id === rootId);
  const c = s.dayCond;
  const made = useMemo(() => (root ? looksOf(root, c) : []), [root, s.renders.length, c]);
  const looks = made.length ? made : root ? [root] : [];
  const miss = root ? missingLooks(root, s.renders, c) : 0;
  const n = looks.length;
  useEffect(() => { setT(0); setPlay(n > 1); }, [rootId, n, c]);
  const dir = useRef(1);
  useEffect(() => {
    if (!play || n < 2) return; let raf = 0, last = performance.now();
    const loop = (now: number) => { const dt = (now - last) / 1000; last = now; setT((x) => { let y = x + dir.current * dt * 0.45; if (y >= n - 1) { y = n - 1; dir.current = -1; } if (y <= 0) { y = 0; dir.current = 1; } return y; }); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [play, n]);
  const running = Object.keys(s.jobs).some((k) => k.startsWith("motion:relight_") && s.jobs[k] === "run");
  const own = async () => { const f = await pickFile(); if (!f) return; const x = await importPhoto(f, { tab: "Scene" }); if (x) { useStore.getState().updateRender(x.id, { lightId: "golden" }); setRootId(x.id); await addEvening(rid(x.id)!, prompt, c); } };
  const fl = Math.floor(t), fr = t - fl;
  const ex = [...exItem(EX.tower)];
  const name = (x: Render) => LIGHTS.find((l) => l.id === x.lightId)?.name ?? "Day";
  return (
    <LabShell title="Day to Night" coach={miss > 0 && isPlain(c) ? "Press here for dusk and night" : undefined} current={looks[Math.round(t)]?.id ?? rootId} spark={{ placeholder: "Mood for dusk and night: warm lights, wet streets after rain, a full moon…" }} tag="Same building, same camera: the light changes and the windows come on"
      examples={<Examples items={ex} current={rootId} onPick={(id) => { const x = rid(id); setRootId(x?.parentId && !x.edit ? x.parentId : id); }} onOwn={own} ownLabel="Your image" />}
      dock={<>
        {n > 1 && <><Big onClick={() => setPlay(!play)}>{play ? <Pause size={17} /> : <Play size={17} />}</Big>
          <Scrub value={t} max={n - 1} onChange={(x) => { setPlay(false); setT(x); }} labels={looks.map(name)} /></>}
        {root && miss > 0 && (running ? <Busy text={isPlain(c) ? "Making dusk and night…" : `Making ${condName(c).toLowerCase()}…`} /> : <Big dark onClick={() => addEvening(root, prompt, c)}><SunMoon size={17} /> {isPlain(c) ? "Make dusk + night" : `Make ${condName(c)}`}</Big>)}
        <CondPop c={c} onPick={(x) => { setPlay(false); s.set({ dayCond: x }); }} />
        {looks[Math.round(t)] && <SaveImg r={looks[Math.round(t)]} />}
        {n > 1 && <SaveVideo name={`play_${rootId}_day_to_night`} n={n} draw={async (c, k) => { const im = await loadImage(looks[k].url); c.canvas.width = im.naturalWidth; c.canvas.height = im.naturalHeight; c.drawImage(im, 0, 0); }} />}
      </>}>
      {root && <ImageStage aspect={aspectValue(root.aspect)}>
        {looks.map((x, i) => <img key={x.id} src={x.url} alt="" style={{ opacity: i === fl ? 1 : i === fl + 1 ? fr : 0, zIndex: i === fl + 1 ? 2 : 1 }} />)}
      </ImageStage>}
    </LabShell>
  );
}

/* =====================================================================================
   7. Living Photo — any image gets a camera move
   ===================================================================================== */
export function Move() {
  const s = useStore();
  const [rec, setRec] = useState<number | null>(null);
  useEffect(() => {
    enterLab("move", { tab: "Motion" }); const h = takeHandoff("move");
    useStore.getState().set({ viewing: h && !rid(h)?.parentId ? h : EX.tower, motion: { ...useStore.getState().motion, move: "orbit", amount: 1, depth: 3, duration: 6, playing: true, seq: [], source: "render" } });
    if (h && rid(h)?.parentId) asStandalone(rid(h)!); // an edited / relit image moves as an image of its own
  }, []);
  const r = s.renders.find((x) => x.id === s.viewing); const base = r ? rootOf(r) : undefined;
  const ready = !!base && motionReady(base, "render", [base.id]);
  const running = Object.keys(s.jobs).some((k) => k.startsWith("motion:") && s.jobs[k] === "run");
  const m = s.motion;
  const own = async () => { const f = await pickFile(); if (!f) return; const x = await importPhoto(f, { tab: "Motion" }); if (x) prepareMotion(rid(x.id)!, "render"); };
  const ex = [...exItem(EX.tower), ...exItem(EX.calle)];
  return (
    <LabShell title="Living Photo" current={base?.id} coach={ready ? undefined : "Press here to bring it to life"} tag={ready ? "A 3D camera move from a single image" : "One step first: depth + the scene behind the building"}
      examples={<Examples items={ex} current={base?.id} onPick={(id) => s.set({ viewing: id })} onOwn={own} ownLabel="Your image" />}
      dock={<>
        {MOVES.map((x) => <Big key={x.key} on={m.move === x.key} onClick={() => s.set({ motion: { ...m, move: x.key, playing: true } })}>{x.label}</Big>)}
        <Sep />
        {!ready ? (running ? <Busy text="Reading depth, rebuilding the background…" /> : <Big dark onClick={() => base && prepareMotion(base, "render")}><Clapperboard size={17} /> Bring it to life</Big>) : <>
          <Big onClick={() => s.set({ motion: { ...m, playing: !m.playing } })}>{m.playing ? <Pause size={17} /> : <Play size={17} />}</Big>
          <Big dark disabled={rec !== null} onClick={async () => { setRec(0); try { await record(base!, m, setRec); } finally { setRec(null); } }}><Download size={17} /> {rec !== null ? `Saving ${Math.round(rec * 100)}%` : "Save video"}</Big>
        </>}
      </>}>
      <Stage />
    </LabShell>
  );
}

/** A relit / edited image gets its own entry (a photo) so it can move without its parent. */
async function asStandalone(r: Render) {
  const b = await fetch(r.url).then((x) => x.blob());
  const f = new File([b], `${(r.edit || "image").replace(/[^\w ]+/g, "").slice(0, 40) || "image"}.jpg`, { type: b.type || "image/jpeg" });
  await importPhoto(f, { tab: "Motion" });
}

/* =====================================================================================
   8. Style Shuffle — one massing, every style
   ===================================================================================== */
export function Styles() {
  const s = useStore();
  const [groupOf, setGroupOf] = useState(() => { const h = useStore.getState().handoff; return h?.lab === "styles" ? h.id : EX.styles[0]; });
  useEffect(() => { enterLab("styles", { tab: "Style", site: null, settingId: "plaza", lightId: "golden", weatherId: "clear", seasonId: "summer", extra: "" }); takeHandoff("styles"); useStore.getState().set({ viewing: groupOf }); }, []);
  const prompt = usePrompt("styles");
  const g0 = s.renders.find((x) => x.id === groupOf);
  const members = g0 ? s.renders.filter((x) => !x.parentId && !x.photo && !x.site && x.volumes?.length && camKey(x) === camKey(g0)) : [];
  const byStyle = (id: string) => members.find((x) => x.styleId === id);
  const r = s.renders.find((x) => x.id === s.viewing);
  const pick = (id: string) => {
    const have = byStyle(id); if (have) { s.set({ viewing: have.id, styleId: id }); return; }
    if (!g0 || s.generating) return;
    s.set({ volumes: copyVols(g0.volumes!), styleId: id, aspect: g0.aspect, viewing: g0.id });
    setTimeout(() => { poseFor(g0, view.size); useStore.getState().set({ extra: prompt }); generateRender(); }, 80);
  };
  const groups: Render[] = []; for (const x of [...EX.styles.map(rid).filter(Boolean) as Render[], ...yours(isRoot3D)]) if (!groups.some((y) => camKey(y) === camKey(x))) groups.push(x);
  return (
    <LabShell title="Style Shuffle" current={s.viewing} spark={{ placeholder: "Details added to new styles: rooftop gardens, lots of people, autumn trees…" }} tag={`Same massing, same camera · ${members.length} of ${STYLES.length} styles made — tap a gray one to render it`}
      examples={<Examples items={groups.map((x) => ({ id: x.id, url: x.url }))} current={groupOf} onPick={(id) => { setGroupOf(id); s.set({ viewing: id }); }} onOwn={() => { location.hash = "#/reality"; }} ownLabel="Your massing" />}
      dock={<>
        <div className="tiles wrap">{STYLES.map((p) => { const have = byStyle(p.id); return <Tile key={p.id} on={r?.styleId === p.id && !!have && r.id === have.id} img={have?.url} swatch={p.swatch} dim={!have} label={p.name} onClick={() => pick(p.id)} />; })}</div>
        {s.generating && <Busy text={`Rendering ${STYLES.find((x) => x.id === s.styleId)?.name}…`} />}
      </>}>
      <Stage three />
    </LabShell>
  );
}

