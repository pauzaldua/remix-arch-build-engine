/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Pro: the same image through the day (Scene tab), and the same shot in other styles (Style tab).
import { useEffect, useRef, useState } from "react";
import { Loader2, SunMoon, Play, Pause } from "lucide-react";
import { useStore, type Render } from "../store";
import { LIGHTS, STYLES } from "../../shared/presets";
import { looksOf, lightRoot, sameShot, isPlain, condName, missingLooks, COND_W, COND_SE } from "../lib/looks";
import { addEvening } from "./MotionTab";
import { VideoBtn } from "./VideoBtn";
import { drawImg } from "../lib/stepsvideo";
import { generateRender } from "./GeneratePanel";

const name = (x: Render) => LIGHTS.find((l) => l.id === x.lightId)?.name ?? "Day";

export function DayNightSection({ r }: { r: Render }) {
  const s = useStore(); const root = lightRoot(r, s.renders); const c = s.dayCond; const looks = looksOf(root, s.renders, c); const miss = missingLooks(root, s.renders, c);
  const [play, setPlay] = useState(false); const dir = useRef(1);
  const running = Object.keys(s.jobs).some((k) => k.startsWith("motion:relight_") && s.jobs[k] === "run");
  const n = looks.length, t = s.dayT ?? -1;
  useEffect(() => () => { useStore.getState().set({ dayT: null }); }, []);
  useEffect(() => {
    if (!play || n < 2) return; let raf = 0, last = performance.now();
    const loop = (now: number) => { const dt = (now - last) / 1000; last = now; const c = useStore.getState().dayT ?? 0; let y = c + dir.current * dt * 0.45; if (y >= n - 1) { y = n - 1; dir.current = -1; } if (y <= 0) { y = 0; dir.current = 1; } useStore.getState().set({ dayT: y }); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [play, n]);
  return (
    <section>
      <div className="shead"><h3>Day to night</h3><span className="mono">{condName(c)} · {n} light{n === 1 ? "" : "s"}</span></div>
      <p className="hint" style={{ margin: 0 }}>This image and its clean relights, in time order. Scrub to crossfade them in the viewer, or save the sequence as a video.</p>
      <div className="looks">{looks.map((x, i) => <button key={x.id} className={`look ${Math.round(t) === i ? "on" : ""}`} onClick={() => { setPlay(false); s.set({ dayT: i }); }}><img src={x.url} alt="" /><span>{name(x)}</span></button>)}</div>
      <div className="row gap">
        <select className="namein light shapesel" title="Weather for the whole sequence" value={c.w || "clear"} onChange={(e) => { setPlay(false); s.set({ dayCond: { ...c, w: e.target.value }, dayT: null }); }}>{COND_W.map(([id, nm]) => <option key={id} value={id}>{nm}</option>)}</select>
        <select className="namein light shapesel" title="Season for the whole sequence" value={c.se || ""} onChange={(e) => { setPlay(false); s.set({ dayCond: { ...c, se: e.target.value || undefined }, dayT: null }); }}>{COND_SE.map(([id, nm]) => <option key={id} value={id}>{id ? nm : "Season as is"}</option>)}</select>
      </div>
      {miss > 0 && <button className="pill wide" disabled={running} onClick={() => addEvening(root, s.relightExtra, c)}>{running ? <><Loader2 size={15} className="spin" /> Relighting…</> : <><SunMoon size={15} /> {isPlain(c) ? "Make dusk + night" : `Make ${condName(c).toLowerCase()}: day → night`} ({miss} call{miss > 1 ? "s" : ""})</>}</button>}
      {n > 1 && <>
        <div className="liftrow">
          <button className="roundbtn sm" onClick={() => { if (s.dayT === null) s.set({ dayT: 0 }); setPlay(!play); }}>{play ? <Pause size={16} /> : <Play size={16} />}</button>
          <label className="slider"><span>Light</span><input type="range" min={0} max={n - 1} step={0.001} value={Math.max(0, t)} onChange={(e) => { setPlay(false); s.set({ dayT: +e.target.value }); }} /><em className="mono">{t < 0 ? "—" : name(looks[Math.round(t)])}</em></label>
        </div>
        {s.dayT !== null && <button className="pill wide" onClick={() => { setPlay(false); s.set({ dayT: null }); }}>Back to this image</button>}
        <VideoBtn name={`${root.id}_day_to_night`} n={n} draw={(c, k) => drawImg(c, looks[k].url)} />
      </>}
    </section>
  );
}

/** Viewer: crossfade between the lights while the scrubber is in use. */
export function DayNightView({ r }: { r: Render }) {
  const s = useStore(); if (s.tab !== "Scene" || s.dayT === null) return null;
  const looks = looksOf(lightRoot(r, s.renders), s.renders, s.dayCond); const t = s.dayT, fl = Math.floor(t), fr = t - fl;
  return <div className="daynight">{looks.map((x, i) => <img key={x.id} src={x.url} alt="" style={{ opacity: i === fl ? 1 : i === fl + 1 ? fr : 0, zIndex: i === fl + 1 ? 2 : 1 }} />)}</div>;
}

/** Render the viewed shot in another style: its own massing + camera (the viewer already sits at that camera). */
function renderAs(r: Render, styleId: string) {
  const s = useStore.getState();
  s.set({ volumes: r.volumes!.map((v) => ({ ...v })), styleId, aspect: r.aspect, site: s.site ? { ...s.site, show: false } : null });
  setTimeout(() => generateRender(), 60);
}
export function SameShotSection({ r }: { r: Render }) {
  const s = useStore(); const shots = sameShot(r, s.renders);
  if (!r.volumes?.length || r.site) return null;
  return (
    <section>
      <div className="shead"><h3>This shot in other styles</h3><span className="mono">{shots.length} of {STYLES.length}</span></div>
      <div className="looks">{shots.map((x) => <button key={x.id} className={`look ${x.id === r.id ? "on" : ""}`} onClick={() => s.set({ viewing: x.id, compare: 1 })}><img src={x.url} alt="" /><span>{STYLES.find((p) => p.id === x.styleId)?.name}</span></button>)}</div>
      <p className="hint" style={{ margin: 0 }}>One click renders this exact shot (same camera, same massing) in a style it doesn't have yet:</p>
      <div className="pills">{STYLES.filter((p) => !shots.some((x) => x.styleId === p.id)).map((p) => (
        <button key={p.id} className="pill dim" disabled={s.generating} title={`Render this shot in ${p.name}`} onClick={() => renderAs(r, p.id)}><span className="psw" style={{ background: p.swatch }} />{p.name}</button>
      ))}</div>
    </section>
  );
}
