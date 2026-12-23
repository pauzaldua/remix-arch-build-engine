/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Pro: one prompt box, always at the bottom of the side panel, whenever something can take your words.
// When a tab has more than one thing that takes text, chips switch between them (a dot = has text).
import { Sparkles, X } from "lucide-react";
import { useStore, type Render } from "../store";

type Key = "extra" | "relightExtra" | "editExtra" | "renoExtra" | "layerWhat" | "matCustom";
interface Target { key: Key; chip: string; label: string; hint: string }
const RENDER: Target = { key: "extra", chip: "Render", label: "Render details (next render)", hint: "Green roof terraces, shops with awnings at street level, red brick base…" };
function targetsFor(tab: string, r?: Render): Target[] {
  if (!r) return [RENDER];
  switch (tab) {
    case "Scene": return [{ key: "relightExtra", chip: "Relight", label: "Relight / dusk + night mood", hint: "Warm windows, wet streets after rain, a full moon…" }, RENDER];
    case "Layers": return [{ key: "layerWhat", chip: "Layer", label: "What to separate or remove (names the layer)", hint: "the tower, the trees on the left, the parked cars…" }, RENDER];
    case "Cutaway": return r.volumes?.length ? [{ key: "editExtra", chip: "Cutaway", label: "Direction for floors, dollhouse + timelapse", hint: "A yellow tower crane, a timber frame, warm furnished interiors…" }, RENDER] : [RENDER];
    case "Motion": return [{ key: "relightExtra", chip: "Dusk + night", label: "Dusk + night mood", hint: "Warm windows, wet streets after rain…" }, RENDER];
    case "Renovate": return [{ key: "renoExtra", chip: "Renovate", label: "Renovation wishes", hint: "A reading nook by the window, a green kitchen, an olive tree…" },
      { key: "matCustom", chip: "Material", label: "Custom material (Apply uses it instead of the tiles)", hint: "Recycled blue glass tiles, whitewashed lime render…" }, RENDER];
    default: return [RENDER];
  }
}
export function PromptBox() {
  const s = useStore(); const r = s.renders.find((x) => x.id === s.viewing);
  const ts = targetsFor(s.tab, r); const pick = ts.find((t) => t.key === s.promptPick[s.tab]) ?? ts[0];
  const v = s[pick.key] as string;
  return (
    <div className={`promptbox ${v.trim() ? "has" : ""}`}>
      <div className="pb-h"><Sparkles size={13} /> {pick.label}{v && <button className="iconbtn" title="Clear" onClick={() => s.set({ [pick.key]: "" } as any)}><X size={13} /></button>}</div>
      <textarea rows={2} placeholder={pick.hint} value={v} onChange={(e) => s.set({ [pick.key]: e.target.value } as any)} />
      {ts.length > 1 && (
        <div className="pb-chips">{ts.map((t) => (
          <button key={t.key} className={`${t.key === pick.key ? "on" : ""} ${(s[t.key] as string).trim() ? "dot" : ""}`} onClick={() => s.set({ promptPick: { ...s.promptPick, [s.tab]: t.key } })}>{t.chip}</button>
        ))}</div>
      )}
    </div>
  );
}
