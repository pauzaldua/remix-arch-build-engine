/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from "react";
import { UPLOAD_RIGHTS_DISCLAIMER } from "./Settings";
import { Plus, Copy, Trash2, ImagePlus, Lock, Unlock, Camera, Eye, EyeOff, X, MoveHorizontal, Wand2, Crosshair, Spline, Loader2 } from "lucide-react";
import { autoMatch } from "../lib/automatch";
import { pickSiteFile, fovToMm, mmToFov, setFov, setHeight, levelHorizon, saveCamera, goCamera } from "../lib/site";
import { getPose } from "../lib/view";
import { useStore, heightOf, type Volume } from "../store";
import { ID_COLORS } from "../../shared/presets";
import { SHAPES, shapeOf, hasFloors } from "../lib/shapes";
import type { Shape } from "../store";

/** Tiny line icons for the shape palette. */
function ShapeIcon({ id }: { id: Shape }) {
  const p: Record<string, string> = {
    cylinder: "M5 5a5 2 0 0 0 10 0a5 2 0 0 0-10 0v10a5 2 0 0 0 10 0V5",
    courtyard: "M3 3h14v14H3zM7 7h6v6H7z",
    dome: "M3 15a7 7 0 0 1 14 0zM3 15h14",
    vault: "M3 15V10a7 5 0 0 1 14 0v5zM3 15h14",
    arch: "M3 17V4h14v13h-4v-6a3 3 0 0 0-6 0v6z",
    colonnade: "M2 4h16M2 17h16M5 5v11M10 5v11M15 5v11",
    gable: "M3 15h14L10 5z",
    wedge: "M3 16h14L3 5z",
    pyramid: "M3 15h14L10 3zM10 3v12",
    cone: "M5 16a5 1.6 0 0 0 10 0L10 2z",
  };
  return <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round"><path d={p[id] ?? "M3 3h14v14H3z"} /></svg>;
}

const css = (i: number) => `rgb(${ID_COLORS[i % ID_COLORS.length].join(",")})`;

function Num({ label, value, step = 0.5, min, onChange, suffix }: { label: string; value: number; step?: number; min?: number; onChange: (n: number) => void; suffix?: string }) {
  return (
    <label className="num">
      <span>{label}</span>
      <input type="number" value={Number.isFinite(value) ? +value.toFixed(2) : 0} step={step} min={min}
        onFocus={() => useStore.getState().commit()}
        onChange={(e) => { const n = parseFloat(e.target.value); if (Number.isFinite(n)) onChange(min !== undefined ? Math.max(min, n) : n); }} />
      {suffix && <em>{suffix}</em>}
    </label>
  );
}

export function MassingTab() {
  const s = useStore();
  const sel = s.volumes.find((v) => v.id === s.selected);
  const up = (p: Partial<Volume>) => sel && s.update(sel.id, p);
  const total = s.volumes.reduce((a, v) => a + v.w * v.d * v.floors, 0);
  return (
    <>
      <section>
        <div className="shead"><h3>Volumes</h3><span className="mono">{Math.round(total).toLocaleString()} m²</span></div>
        <div className="vlist">
          {s.volumes.map((v) => (
            <button key={v.id} className={`vrow ${v.id === s.selected ? "on" : ""}`} onClick={() => s.set({ selected: v.id })}>
              <span className="dot" style={{ background: css(v.idIndex) }} />
              <span className="vname">{v.name}</span>
              <span className="mono vmeta">{(v.shape ?? "box") !== "box" ? `${shapeOf(v).name.toLowerCase()} · ` : ""}{hasFloors(v) ? `${v.floors} fl · ` : ""}{heightOf(v).toFixed(0)} m</span>
            </button>
          ))}
        </div>
        <div className="shapes">
          {SHAPES.filter((x) => x.id !== "box").map((x) => (
            <button key={x.id} className="shp" title={`Add ${x.name.toLowerCase()}: ${x.hint}`} onClick={() => s.add(x.id)}><ShapeIcon id={x.id} />{x.name}</button>
          ))}
        </div>
        <div className="pills3">
          <button className="pill" onClick={() => s.add()}><Plus size={14} /> Add</button>
          <button className="pill" onClick={s.duplicate} disabled={!sel}><Copy size={14} /> Duplicate</button>
          <button className="pill" onClick={s.remove} disabled={!sel}><Trash2 size={14} /> Delete</button>
        </div>
      </section>

      {sel ? (
        <section>
          <div className="shead"><h3>Selected</h3><span className="mono">{(sel.w * sel.d).toFixed(0)} m² · {heightOf(sel).toFixed(1)} m</span></div>
          <input className="namein" value={sel.name} onFocus={() => s.commit()} onChange={(e) => up({ name: e.target.value })} />
          <select className="namein light shapesel" value={sel.shape ?? "box"} onChange={(e) => { s.commit(); const sp = SHAPES.find((x) => x.id === e.target.value)!; up({ shape: sp.id, ...(sp.id === "colonnade" && !sel.count ? { count: 8 } : {}) }); }}>
            {SHAPES.map((x) => <option key={x.id} value={x.id}>{x.name} — {x.hint}</option>)}
          </select>
          <div className="grid2">
            <Num label="Width" value={sel.w} min={1} onChange={(w) => up({ w })} suffix="m" />
            <Num label="Depth" value={sel.d} min={1} onChange={(d) => up({ d })} suffix="m" />
            {hasFloors(sel) ? <>
              <Num label="Floors" value={sel.floors} step={1} min={1} onChange={(floors) => up({ floors: Math.round(floors) })} />
              <Num label="Floor h" value={sel.floorH} step={0.1} min={2.4} onChange={(floorH) => up({ floorH })} suffix="m" />
            </> : <>
              <Num label="Height" value={heightOf(sel)} step={0.5} min={0.5} onChange={(h) => up({ floors: 1, floorH: h })} suffix="m" />
              {sel.shape === "colonnade" ? <Num label="Columns" value={sel.count ?? 8} step={1} min={2} onChange={(count) => up({ count: Math.round(count) })} /> : <span />}
            </>}
            <Num label="X" value={sel.x} onChange={(x) => up({ x })} suffix="m" />
            <Num label="Z" value={sel.z} onChange={(z) => up({ z })} suffix="m" />
            <Num label="Lift" value={sel.y0} min={0} onChange={(y0) => up({ y0 })} suffix="m" />
            <Num label="Rotate" value={sel.rot} step={5} onChange={(rot) => up({ rot })} suffix="°" />
          </div>
          <div className="idpick">
            <span>ID colour</span>
            {ID_COLORS.map((_, i) => (
              <button key={i} className={`sw ${sel.idIndex === i ? "on" : ""}`} style={{ background: css(i) }}
                onClick={() => s.update(sel.id, { idIndex: i }, true)} title="Colour this volume gets in the ID pass" />
            ))}
          </div>
        </section>
      ) : (
        <p className="hint">Select a volume in the viewport or the list. <b>Alt</b> + drag orbits, Alt + middle pans, wheel zooms.</p>
      )}
      <SiteSection />
      <CameraSection />
    </>
  );
}

function SiteSection() {
  const s = useStore(); const site = s.site;
  const [busy, setBusy] = useState(false); const [height, setH] = useState(1.7);
  return (
    <section>
      <div className="shead"><h3>Site photo</h3>{site && <span className="mono">{site.w}×{site.h} → {s.aspect}</span>}</div>
      {!site ? (
        <>
          <p className="hint" style={{ margin: 0 }}>Put a photo of a real place behind the boxes, match the camera to it, and the render builds your massing into the photo.</p>
          <button className="pill wide" onClick={pickSiteFile}><ImagePlus size={15} /> Add site photo</button>
          <p className="hint" style={{ margin: 0, fontSize: 11, opacity: 0.78 }}>{UPLOAD_RIGHTS_DISCLAIMER}</p>
        </>
      ) : (
        <>
          <div className="sitecard">
            <img src={site.url} />
            <div className="sitebtns">
              <button className="iconbtn" title={site.show ? "Hide photo" : "Show photo"} onClick={() => s.set({ site: { ...site, show: !site.show } })}>{site.show ? <Eye size={15} /> : <EyeOff size={15} />}</button>
              <button className="iconbtn" title="Replace" onClick={pickSiteFile}><ImagePlus size={15} /></button>
              <button className="iconbtn" title="Remove" onClick={() => s.set({ site: null, gridOpacity: 1 })}><X size={15} /></button>
            </div>
          </div>
          <label className="slider"><span>Photo</span><input type="range" min={0.1} max={1} step={0.01} value={site.opacity} onChange={(e) => s.set({ site: { ...site, opacity: +e.target.value } })} /><em className="mono">{Math.round(site.opacity * 100)}%</em></label>
          <label className="slider"><span>Grid</span><input type="range" min={0} max={1} step={0.01} value={s.gridOpacity} onChange={(e) => s.set({ gridOpacity: +e.target.value })} /><em className="mono">{Math.round(s.gridOpacity * 100)}%</em></label>
          <label className="toggle"><input type="checkbox" checked={s.matchPhoto} onChange={(e) => s.set({ matchPhoto: e.target.checked })} /><span />Match the photo's light</label>
          <div className="matchbox">
            <div className="row gap">
              <button className="pill dark grow" disabled={busy} onClick={async () => { setBusy(true); try { await autoMatch(height); } finally { setBusy(false); } }}>
                {busy ? <Loader2 size={15} className="spin" /> : <Wand2 size={15} />} Auto match camera</button>
              <label className="num tiny"><span>Eye</span><input type="number" step={0.1} value={height} onChange={(e) => setH(Math.max(0.3, parseFloat(e.target.value) || 1.7))} /><em>m</em></label>
            </div>
            {s.match && (
              <>
                <div className="mono matchread">
                  {Math.round(12 / Math.tan((s.match.solve.fovV * Math.PI) / 360))} mm · pitch {s.match.solve.pitch.toFixed(1)}° · roll {s.match.solve.roll.toFixed(1)}° · {s.match.solve.segments.length} lines, {Math.round(s.match.solve.support * 100)}% agree
                </div>
                {s.match.note && <p className="hint warn" style={{ margin: 0 }}>{s.match.note}</p>}
                <div className="pills">
                  <button className={`pill ${s.placing ? "on" : ""}`} onClick={() => s.set({ placing: !s.placing })}><Crosshair size={14} /> Click to place</button>
                  <div className="seg" title="Where the click puts the massing"><button className={!s.placeFront ? "on" : ""} onClick={() => s.set({ placeFront: false })}>Centre</button><button className={s.placeFront ? "on" : ""} onClick={() => s.set({ placeFront: true })}>Front edge</button></div>
                  <button className={`pill ${s.match.showLines ? "on" : ""}`} onClick={() => s.set({ match: { ...s.match!, showLines: !s.match!.showLines } })}><Spline size={14} /> Lines</button>
                </div>
                <p className="hint" style={{ margin: 0 }}><b>Click to place:</b> click the spot on the ground where the selected volume (or the massing) should stand. Drag the yellow horizon line to fine-tune the tilt, then lock the camera.</p>
              </>
            )}
            {!s.match && <p className="hint" style={{ margin: 0 }}>Finds the building lines in the photo and solves lens, tilt and direction. Eye = camera height above the ground (1.7 m for a photo taken standing).</p>}
          </div>
        </>
      )}
    </section>
  );
}

function CameraSection() {
  const s = useStore();
  const [pose, setP] = useState(getPose());
  const [editing, setEditing] = useState<string | null>(null);
  useEffect(() => { const t = setInterval(() => setP(getPose()), 400); return () => clearInterval(t); }, []);
  const mm = pose ? fovToMm(pose.fov) : 50;
  return (
    <section>
      <div className="shead"><h3>Camera</h3>{pose && <span className="mono">h {pose.pos[1].toFixed(1)} m · {Math.round(mm)} mm</span>}</div>
      <label className="toggle"><input type="checkbox" checked={s.camLock} onChange={(e) => s.set({ camLock: e.target.checked })} /><span />{s.camLock ? <><Lock size={13} /> Camera locked</> : <><Unlock size={13} /> Camera free</>}</label>
      <label className="slider"><span>Lens</span><input type="range" min={14} max={135} step={1} value={Math.round(mm)} disabled={s.camLock} onChange={(e) => setFov(mmToFov(+e.target.value))} /><em className="mono">{Math.round(mm)}mm</em></label>
      <div className="lenses">{[18, 24, 35, 50, 85].map((l) => <button key={l} className={Math.abs(mm - l) < 0.6 ? "on" : ""} disabled={s.camLock} title={`${l} mm lens`} onClick={() => setFov(mmToFov(l))}>{l}mm</button>)}</div>
      <div className="grid2">
        <label className="num"><span>Height</span><input type="number" step={0.5} value={pose ? +pose.pos[1].toFixed(1) : 0} disabled={s.camLock} onChange={(e) => { const n = parseFloat(e.target.value); if (Number.isFinite(n)) setHeight(Math.max(0.3, n)); }} /><em>m</em></label>
        <button className="pill" disabled={s.camLock} onClick={levelHorizon} title="Point the camera straight ahead (vertical lines stay vertical)"><MoveHorizontal size={14} /> Level</button>
      </div>
      <div className="shead sub"><h4>Saved cameras</h4><button className="pill small" onClick={saveCamera}><Camera size={13} /> Save</button></div>
      <div className="vlist">
        {s.cameras.map((c) => (
          <div key={c.id} className="vrow cam" onClick={() => goCamera(c)}>
            {c.site ? <img className="camthumb" src={c.site.url} /> : <span className="camthumb none"><Camera size={13} /></span>}
            {editing === c.id
              ? <input className="camname" autoFocus value={c.name} onClick={(e) => e.stopPropagation()} onBlur={() => setEditing(null)} onKeyDown={(e) => e.key === "Enter" && setEditing(null)}
                  onChange={(e) => s.set({ cameras: s.cameras.map((x) => x.id === c.id ? { ...x, name: e.target.value } : x) })} />
              : <span className="camname" title="Double-click to rename" onDoubleClick={(e) => { e.stopPropagation(); setEditing(c.id); }}>{c.name}</span>}
            <span className="mono vmeta">{c.aspect} · {Math.round(fovToMm(c.pose.fov))}mm</span>
            <button className="iconbtn" title="Delete" onClick={(e) => { e.stopPropagation(); s.set({ cameras: s.cameras.filter((x) => x.id !== c.id) }); }}><Trash2 size={14} /></button>
          </div>
        ))}
        {!s.cameras.length && <p className="hint" style={{ margin: 0 }}>Saved cameras keep position, lens, frame and their site photo.</p>}
      </div>
    </section>
  );
}
