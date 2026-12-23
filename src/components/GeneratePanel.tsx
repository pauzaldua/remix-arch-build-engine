/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { shapeOf, hasFloors } from "../lib/shapes";
import { RenovateTab } from "./RenovateTab";
import { MotionTab } from "./MotionTab";
import { Sparkles, Loader2, RotateCcw, SunMoon } from "lucide-react";
import { useStore, heightOf } from "../store";
import { STYLES, SETTINGS, LIGHTS, WEATHERS, SEASONS, ASPECTS, type Preset } from "../../shared/presets";
import { capturePasses, gateRect } from "../lib/capture";
import { getPose, view } from "../lib/view";
import { MassingTab } from "./ScenePanel";
import { LayersTab } from "./LayersTab";
import { CutawayTab } from "./CutawayTab";
import { PromptBox } from "./PromptBox";
import { DayNightSection, SameShotSection } from "./DayNight";
import { jobFetch } from "../lib/jobs";

function Pills({ items, value, onPick, swatch }: { items: Preset[]; value: string; onPick: (id: string) => void; swatch?: boolean }) {
  return (
    <div className="pills">
      {items.map((p) => (
        <button key={p.id} className={`pill ${value === p.id ? "on" : ""}`} onClick={() => onPick(p.id)} title={p.prompt}>
          {swatch && <span className="psw" style={{ background: p.swatch }} />}{p.name}
        </button>
      ))}
    </div>
  );
}

export async function generateRender() {
  const s = useStore.getState();
  const pose = getPose(); if (!pose || s.generating || !s.volumes.length) return;
  const g = gateRect(view.size.w, view.size.h, s.aspect);
  const siteImg = s.site?.show ? await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = bad; i.src = s.site!.url; }) : null;
  const passes = capturePasses(s.volumes, pose, view.size.h, g.h, s.aspect, 1024, siteImg);
  s.set({ generating: true, error: null, selected: null, viewing: null });
  const n = Math.max(1, s.variations || 1), batch = n > 1 ? `b_${Date.now().toString(36)}` : undefined;
  let first = true;
  const one = async () => {
    const r = await jobFetch("/api/render", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: s.projectId, styleId: s.styleId, settingId: s.settingId, lightId: s.lightId, weatherId: s.weatherId, seasonId: s.seasonId, extra: s.extra,
        aspect: s.aspect, imageSize: s.imageSize, gray: passes.gray, idmap: passes.idmap, site: passes.site, matchPhoto: s.matchPhoto,
        volumes: s.volumes.map((v) => ({ name: v.name, floors: v.floors, height: heightOf(v), idIndex: v.idIndex, shape: (v.shape ?? "box") === "box" ? undefined : shapeOf(v).prompt(v), floored: hasFloors(v) })),
      }),
    });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
    const render = { id: j.id, url: j.url, created: Date.now(), camera: pose, aspect: s.aspect, site: s.site?.show ? s.site.url : undefined, matchPhoto: s.site?.show ? s.matchPhoto : undefined, volumes: s.volumes.map((v) => ({ ...v })),
      styleId: s.styleId, settingId: s.settingId, lightId: s.lightId, weatherId: s.weatherId, seasonId: s.seasonId, extra: s.extra, ms: j.ms, batch,
      capFov: (2 * Math.atan(Math.tan((pose.fov * Math.PI) / 360) * (g.h / view.size.h)) * 180) / Math.PI };
    useStore.setState((st) => ({ renders: [render, ...st.renders], ...(first ? { viewing: j.id, compare: 1, ghost: 0 } : {}) })); first = false;
  };
  // variations run in parallel; each one is added to the roll as soon as it lands
  const res = await Promise.allSettled(Array.from({ length: n }, one));
  const bad = res.find((x) => x.status === "rejected") as PromiseRejectedResult | undefined;
  if (bad) useStore.setState({ error: String(bad.reason?.message || bad.reason) });
  useStore.setState({ generating: false });
}

export async function relightCurrent() {
  const s = useStore.getState(); const r = s.renders.find((x) => x.id === s.viewing); if (!r || s.busy) return;
  s.set({ busy: "Relighting: same scene, new time / weather / season…", error: null });
  try {
    const res = await jobFetch("/api/relight", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: s.projectId, renderId: r.id, image: r.url, lightId: s.lightId, weatherId: s.weatherId, seasonId: s.seasonId, aspect: r.aspect, extra: s.relightExtra || undefined }) });
    const j = await res.json(); if (!res.ok) throw new Error(j.error || `HTTP ${res.status}`);
    const v = { ...r, id: j.id, url: j.url, created: Date.now(), ms: j.ms, parentId: r.id, lightId: s.lightId, weatherId: s.weatherId, seasonId: s.seasonId, edit: undefined, batch: undefined, renoTl: undefined,
      analysis: undefined, layers: undefined, cuts: undefined, volumes: r.volumes ?? s.volumes.map((x) => ({ ...x })) };
    useStore.setState((st) => ({ renders: [v, ...st.renders], viewing: j.id, compare: 1, ghost: 0 }));
  } catch (e: any) { useStore.getState().set({ error: String(e.message || e) }); } finally { useStore.getState().set({ busy: null }); }
}

const TABS = ["Massing", "Style", "Scene", "Layers", "Cutaway", "Motion", "Renovate"] as const;

export function SidePanel() {
  const s = useStore();
  const tab = s.tab; const setTab = (t: (typeof TABS)[number]) => s.set({ tab: t });
  const viewingR = s.renders.find((x) => x.id === s.viewing);
  const reset = () => s.set({ styleId: "mediterranean", settingId: "plaza", lightId: "golden", extra: "" });
  return (
    <aside className="side card">
      <div className="tabs">
        {TABS.map((t) => (
          <button key={t} className={`tab ${tab === t ? "on" : ""}`} onClick={() => setTab(t)}>
            {t}{t === "Massing" && <span className="badge">{s.volumes.length}</span>}{t === "Layers" && !!s.renders.find((r) => r.id === s.viewing)?.layers?.length && <span className="badge">{s.renders.find((r) => r.id === s.viewing)!.layers!.length}</span>}
          </button>
        ))}
      </div>
      <div className="side-body">
        {tab === "Massing" && <MassingTab />}
        {tab === "Style" && (
          <>
            <section>
              <div className="shead"><h3>Architecture Style</h3><button className="iconbtn" title="Reset presets" onClick={reset}><RotateCcw size={15} /></button></div>
              <Pills items={STYLES} value={s.styleId} onPick={(styleId) => s.set({ styleId })} swatch />
            </section>
            {viewingR && <SameShotSection r={viewingR} />}
          </>
        )}
        {tab === "Scene" && (
          <>
            {viewingR && (
              <section className="relight">
                <div className="shead"><h3>This render</h3><span className="mono">{LIGHTS.find((p) => p.id === viewingR.lightId)?.name} · {WEATHERS.find((p) => p.id === viewingR.weatherId)?.name ?? "—"} · {SEASONS.find((p) => p.id === viewingR.seasonId)?.name ?? "—"}</span></div>
                <p className="hint" style={{ margin: 0 }}>Pick a time, weather and season below and relight this render. Same camera and buildings, so the new version lines up and gets its own layers and cutaways.</p>
                <button className="pill wide dark" disabled={!!s.busy} onClick={relightCurrent}>{s.busy ? <Loader2 size={15} className="spin" /> : <SunMoon size={15} />} Relight this render</button>
              </section>
            )}
            {viewingR && (
              <DayNightSection r={viewingR} />
            )}
            <section>
              <div className="shead"><h3>Setting</h3></div>
              <Pills items={SETTINGS} value={s.settingId} onPick={(settingId) => s.set({ settingId })} swatch />
            </section>
            <section>
              <div className="shead"><h3>Time of day</h3></div>
              <Pills items={LIGHTS} value={s.lightId} onPick={(lightId) => s.set({ lightId })} swatch />
            </section>
            <section>
              <div className="shead"><h3>Weather</h3></div>
              <Pills items={WEATHERS} value={s.weatherId} onPick={(weatherId) => s.set({ weatherId })} swatch />
            </section>
            <section>
              <div className="shead"><h3>Season</h3></div>
              <Pills items={SEASONS} value={s.seasonId} onPick={(seasonId) => s.set({ seasonId })} swatch />
            </section>
            <section>
              <div className="shead"><h3>Frame</h3><span className="mono">{s.aspect} · {s.imageSize}</span></div>
              <div className="seg">
                {ASPECTS.map((a) => <button key={a} className={s.aspect === a ? "on" : ""} onClick={() => s.set({ aspect: a, viewing: null })}>{a}</button>)}
              </div>
              <div className="seg">
                {(["1K", "2K"] as const).map((a) => <button key={a} className={s.imageSize === a ? "on" : ""} onClick={() => s.set({ imageSize: a })}>{a === "1K" ? "1K · faster" : "2K · detail"}</button>)}
              </div>
            </section>
          </>
        )}
        {tab === "Layers" && <LayersTab />}
        {tab === "Cutaway" && <CutawayTab />}
        {tab === "Motion" && <MotionTab />}
        {tab === "Renovate" && <RenovateTab />}
      </div>
      <div className="side-foot">
        {s.busy && <div className="busyline"><Loader2 size={14} className="spin" /> {s.busy}</div>}
        {s.error && <div className="err" onClick={() => s.set({ error: null })}>{s.error}</div>}
        <PromptBox />
        <div className="ctarow">
          <button className="cta" onClick={generateRender} disabled={s.generating || !s.volumes.length}>
            {s.generating ? <><Loader2 size={17} className="spin" /> Rendering{s.variations > 1 ? ` ${s.variations} options` : ""}…</> : <><Sparkles size={17} /> Render{s.variations > 1 ? ` ×${s.variations}` : ""}</>}
          </button>
          <button className={`vbtn ${s.variations > 1 ? "on" : ""}`} title="Variations: make 3 options at once (renders, material swaps, renovations)" onClick={() => s.set({ variations: s.variations > 1 ? 1 : 3 })}>×3</button>
        </div>
      </div>
    </aside>
  );
}
