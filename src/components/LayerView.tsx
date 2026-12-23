/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { levelled } from "../lib/shapes";
import { drawReno } from "./RenovateTab";
import { useEffect, useRef } from "react";
import { useStore, type Render } from "../store";
import { compositeStack, selectionMask, tintCanvas, loadImage } from "../lib/layers";
import { useAnalysis } from "./LayersTab";
import { drawCut, drawSite, volumesOf, SITE } from "./CutawayTab";

/** The render as a layer stack (base + clean plates + elements), the pick preview, and click-to-pick. */
export function LayerView({ r }: { r: Render }) {
  const { compare, ghost, tab, pick, layerView, soloLayer, lift, cut, set, renoStage } = useStore();
  const cv = useRef<HTMLCanvasElement>(null), tint = useRef<HTMLCanvasElement>(null);
  const a = useAnalysis();
  const picking = tab === "Layers" && !!a;

  useEffect(() => {
    const c = cv.current!; const ctx = c.getContext("2d")!; let live = true;
    (async () => {
      const base = await loadImage(r.url); if (!live) return;
      const W = Math.min(2048, base.naturalWidth), H = Math.round(W * base.naturalHeight / base.naturalWidth);
      if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
      if (tab === "Cutaway" && cut.show && cut.volumeId === SITE) { await drawSite(ctx, r, cut.stage); return; }
      const cv_ = tab === "Cutaway" && cut.show ? volumesOf(r).find((v) => v.id === cut.volumeId) : null;
      if (cv_) { await drawCut(ctx, r, cv_, cut.mode, Math.min(cut.level, levelled(cv_).floors), cut.stage); return; }
      if (tab === "Renovate" && renoStage !== null && r.parentId && r.renoTl) { await drawReno(ctx, r, renoStage); return; }
      if (layerView !== "image" && r.analysis && tab === "Layers") {
        const im = await loadImage(layerView === "ids" ? r.analysis.seg : r.analysis.depth); if (!live) return;
        ctx.clearRect(0, 0, W, H); ctx.drawImage(im, 0, 0, W, H);
      } else await compositeStack(ctx, r.url, r.layers ?? [], soloLayer, lift);
    })();
    return () => { live = false; };
  }, [r.url, r.layers, layerView, tab, soloLayer, r.analysis, lift, cut, r.cuts, renoStage, r.renoTl]);

  useEffect(() => {
    const t = tint.current!; const ctx = t.getContext("2d")!;
    if (!picking || !a) { ctx.clearRect(0, 0, t.width, t.height); return; }
    t.width = a.w; t.height = a.h; ctx.clearRect(0, 0, a.w, a.h);
    ctx.drawImage(tintCanvas(selectionMask(a, pick), a.w, a.h), 0, 0);
  }, [picking, a, pick]);

  const onPick = (e: React.PointerEvent) => {
    if (!picking || !a) return;
    const b = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const x = Math.floor(((e.clientX - b.left) / b.width) * a.w), y = Math.floor(((e.clientY - b.top) / b.height) * a.h);
    const id = a.ids[Math.max(0, Math.min(a.h - 1, y)) * a.w + Math.max(0, Math.min(a.w - 1, x))];
    const ids = pick.ids.includes(id) ? pick.ids.filter((v) => v !== id) : [...pick.ids, id];
    set({ pick: { ...pick, ids } });
  };

  const clip = tab === "Layers" || tab === "Cutaway" ? "none" : `inset(0 ${(1 - compare) * 100}% 0 0)`;
  return (
    <>
      <canvas ref={cv} className={`stackcv ${soloLayer ? "solo" : ""}`} style={{ opacity: tab === "Layers" || tab === "Cutaway" ? 1 : 1 - ghost, clipPath: clip }} />
      <canvas ref={tint} className="tintcv" />
      {picking && <div className="pickzone" onPointerDown={onPick} title="Click to add / remove objects" />}
    </>
  );
}
