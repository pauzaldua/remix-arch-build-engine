/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { exportPsd, exportPassesPng, exportDepthExr } from "../lib/export";
import { useEffect, useState } from "react";
import { ScanSearch, Scissors, Eraser, Eye, EyeOff, Trash2, Download, Loader2, X, Focus } from "lucide-react";
import { useStore, type Layer, type Render } from "../store";
import { SEG_PALETTE, SEG_NAMES, aspectValue } from "../../shared/presets";
import { loadAnalysis, selectionMask, coverage, maskForModel, type Analysis } from "../lib/layers";
import { jobFetch } from "../lib/jobs";

const rgb = (c: number[]) => `rgb(${c.join(",")})`;

export function useAnalysis() {
  const r = useStore((s) => s.renders.find((x) => x.id === s.viewing));
  const [a, setA] = useState<Analysis | null>(null);
  useEffect(() => {
    setA(null); if (!r?.analysis) return;
    let live = true; loadAnalysis(r, aspectValue(r.aspect))!.then((v) => live && setA(v)); return () => { live = false; };
  }, [r?.analysis?.seg, r?.analysis?.depth]);
  return a;
}

async function post(url: string, body: any) {
  const r = await jobFetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json(); if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`); return j;
}

export async function analyzeCurrent() {
  const s = useStore.getState(); const r = s.renders.find((x) => x.id === s.viewing); if (!r || s.busy) return;
  s.set({ busy: "Analysing render: object IDs + depth…", error: null });
  try {
    const j = await post("/api/analyze", { projectId: s.projectId, renderId: r.id, image: r.url, aspect: r.aspect });
    s.updateRender(r.id, { analysis: { seg: j.seg, depth: j.depth } });
  } catch (e: any) { s.set({ error: String(e.message || e) }); } finally { useStore.getState().set({ busy: null }); }
}

async function makeLayer(kind: Layer["kind"], a: Analysis, name: string) {
  const s = useStore.getState(); const r = s.renders.find((x) => x.id === s.viewing); if (!r || s.busy) return;
  const m = selectionMask(a, s.pick); if (coverage(m) < 0.0005) return s.set({ error: "Pick something first: click objects on the image or set a depth range." });
  const label = name.trim() || (s.pick.ids.length ? s.pick.ids.map((i) => SEG_NAMES[i]).join(" + ") + " region" : "depth slice");
  s.set({ busy: kind === "element" ? `Extracting “${label}” with alpha…` : `Removing “${label}”, rebuilding what's behind…`, error: null });
  try {
    const mask = await maskForModel(m, a.w, a.h);
    const what = name.trim() ? `the ${name.trim()}` : "the selected object(s)";
    const j = await post("/api/layer", { projectId: s.projectId, renderId: r.id, image: r.url, mask, kind, what, aspect: r.aspect });
    const layer: Layer = { id: j.id, kind, name: label, url: j.url, mask: j.mask, hasAlpha: j.hasAlpha, visible: true };
    const cur = useStore.getState().renders.find((x) => x.id === r.id)!;
    useStore.getState().updateRender(r.id, { layers: [...(cur.layers ?? []), layer] });
    useStore.getState().set({ pick: { ...useStore.getState().pick, ids: [] } });
  } catch (e: any) { useStore.getState().set({ error: String(e.message || e) }); } finally { useStore.getState().set({ busy: null }); }
}

export function LayersTab() {
  const s = useStore();
  const r = s.renders.find((x) => x.id === s.viewing);
  const a = useAnalysis();
  const name = s.layerWhat;
  if (!r) return <p className="hint">Open a render from the roll under the viewport to work with its layers.</p>;
  const layers = r.layers ?? [];
  const setLayer = (id: string, p: Partial<Layer>) => s.updateRender(r.id, { layers: layers.map((l) => (l.id === id ? { ...l, ...p } : l)) });
  const cov = a ? coverage(selectionMask(a, s.pick)) : 0;
  return (
    <>
      {!r.analysis ? (
        <section>
          <div className="shead"><h3>Analyse</h3></div>
          <p className="hint" style={{ margin: 0 }}>Nano Banana 3 makes an object-ID matte and a depth map of this render (two calls in parallel, about a minute). Then you can pick objects and depth slices.</p>
          <button className="pill wide" onClick={analyzeCurrent} disabled={!!s.busy}>
            {s.busy ? <Loader2 size={15} className="spin" /> : <ScanSearch size={15} />} Analyse render
          </button>
        </section>
      ) : (
        <>
          <section>
            <div className="shead"><h3>Pick</h3><span className="mono">{(cov * 100).toFixed(1)}% selected</span></div>
            <div className="seg">
              {(["image", "ids", "depth"] as const).map((v) => <button key={v} className={s.layerView === v ? "on" : ""} onClick={() => s.set({ layerView: v })}>{v === "image" ? "Image" : v === "ids" ? "Object IDs" : "Depth"}</button>)}
            </div>
            <p className="hint" style={{ margin: 0 }}>Click objects on the image to add or remove them. Combine with a depth range, e.g. trees AND near.</p>
            <div className="idchips">
              {a && SEG_PALETTE.map((c, i) => a.counts[i] > 0.002 && (
                <button key={i} className={`idchip ${s.pick.ids.includes(i) ? "on" : ""}`} title={`${(a.counts[i] * 100).toFixed(1)}% of the image`}
                  onClick={() => s.set({ pick: { ...s.pick, ids: s.pick.ids.includes(i) ? s.pick.ids.filter((x) => x !== i) : [...s.pick.ids, i] } })}>
                  <span className="psw" style={{ background: rgb(c) }} />{SEG_NAMES[i]}
                </button>
              ))}
              {s.pick.ids.length > 0 && <button className="idchip clear" onClick={() => s.set({ pick: { ...s.pick, ids: [] } })}><X size={12} /> clear</button>}
            </div>
            <label className="toggle"><input type="checkbox" checked={s.pick.useDepth} onChange={(e) => s.set({ pick: { ...s.pick, useDepth: e.target.checked } })} /><span />Depth range</label>
            {s.pick.useDepth && (
              <div className="range2">
                <label className="slider"><span>Far</span><input type="range" min={0} max={1} step={0.01} value={s.pick.depth[0]}
                  onChange={(e) => s.set({ pick: { ...s.pick, depth: [Math.min(+e.target.value, s.pick.depth[1]), s.pick.depth[1]] } })} /><em className="mono">{s.pick.depth[0].toFixed(2)}</em></label>
                <label className="slider"><span>Near</span><input type="range" min={0} max={1} step={0.01} value={s.pick.depth[1]}
                  onChange={(e) => s.set({ pick: { ...s.pick, depth: [s.pick.depth[0], Math.max(+e.target.value, s.pick.depth[0])] } })} /><em className="mono">{s.pick.depth[1].toFixed(2)}</em></label>
              </div>
            )}
          </section>
          <section>
            <div className="shead"><h3>Make layer</h3></div>
            <p className="hint" style={{ margin: 0 }}>{name.trim() ? <>Layer: <b>{name.trim()}</b> (from the prompt box)</> : "Name what you picked in the prompt box (helps the model): tower, trees, front wing…"}</p>
            <div className="pills">
              <button className="pill" disabled={!a || !!s.busy || cov < 0.0005} onClick={() => a && makeLayer("element", a, name)} title="Isolated element with alpha, hidden parts rebuilt"><Scissors size={15} /> Extract</button>
              <button className="pill" disabled={!a || !!s.busy || cov < 0.0005} onClick={() => a && makeLayer("plate", a, name)} title="Remove it and rebuild what's behind"><Eraser size={15} /> Remove</button>
            </div>
          </section>
        </>
      )}
      <section>
        <div className="shead"><h3>Stack</h3><span className="mono">{layers.length} layer{layers.length === 1 ? "" : "s"}</span></div>
        <div className="stack">
          {[...layers].reverse().map((l) => (
            <div key={l.id} className={`lrow ${s.soloLayer === l.id ? "on" : ""}`}>
              <button className="iconbtn" onClick={() => setLayer(l.id, { visible: !l.visible })} title="Show / hide">{l.visible ? <Eye size={15} /> : <EyeOff size={15} />}</button>
              <span className={`ltag ${l.kind}`}>{l.kind === "element" ? "Element" : "Removed"}</span>
              <span className="lname">{l.name}</span>
              <button className="iconbtn" title="Solo (view this layer alone)" onClick={() => s.set({ soloLayer: s.soloLayer === l.id ? null : l.id })}><Focus size={15} /></button>
              <a className="iconbtn" href={l.url} download={`${l.id}.png`} title="Download"><Download size={15} /></a>
              <button className="iconbtn" title="Delete" onClick={() => { s.updateRender(r.id, { layers: layers.filter((x) => x.id !== l.id) }); if (s.soloLayer === l.id) s.set({ soloLayer: null }); }}><Trash2 size={15} /></button>
            </div>
          ))}
          <div className="lrow base"><span className="ltag">Base</span><span className="lname">Render</span></div>
        </div>
        {layers.some((l) => l.kind === "element") && (
          <label className="slider"><span>Lift</span><input type="range" min={0} max={1} step={0.01} value={s.lift} onChange={(e) => s.set({ lift: +e.target.value })} /><em className="mono">{Math.round(s.lift * 100)}%</em></label>
        )}
      </section>
      <ExportSection r={r} />
    </>
  );
}

/** For compositing: a layered PSD, every pass as PNG, and the depth as a float EXR. */
function ExportSection({ r }: { r: Render }) {
  const [busy, setBusy] = useState<string | null>(null);
  const run = (k: string, f: () => Promise<void>) => async () => { setBusy(k); try { await f(); } catch (e: any) { useStore.getState().set({ error: String(e.message || e) }); } finally { setBusy(null); } };
  return (
    <section>
      <div className="shead"><h3>Export</h3><span className="mono">for comp</span></div>
      <p className="hint" style={{ margin: 0 }}>PSD: render, clean plates and elements as layers, the passes as hidden layers. PNG: the render + every pass at full size (massing gray + ID, AI ID + depth, element matte). EXR: the AI depth as a float Z channel (1 = near, relative).</p>
      <div className="seg">
        <button disabled={!!busy} onClick={run("psd", () => exportPsd(r))}>{busy === "psd" ? "Writing…" : "Layers · PSD"}</button>
        <button disabled={!!busy} onClick={run("png", () => exportPassesPng(r))}>{busy === "png" ? "Saving…" : "Passes · PNG"}</button>
        <button disabled={!!busy || !(r.analysis?.depth || r.motion?.depth)} title={r.analysis?.depth || r.motion?.depth ? "" : "Make the AI passes first"} onClick={run("exr", () => exportDepthExr(r))}>{busy === "exr" ? "Writing…" : "Depth · EXR"}</button>
      </div>
    </section>
  );
}
