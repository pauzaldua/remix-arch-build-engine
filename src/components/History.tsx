/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from "react";
import { X, Box, ImagePlus, Star, Presentation, ChevronLeft, ChevronRight } from "lucide-react";
import { importPhoto } from "./RenovateTab";
import { useStore, type Render } from "../store";
import { STYLES, LIGHTS, WEATHERS } from "../../shared/presets";

const FILTERS = [["all", "All"], ["fav", "★"], ["renders", "Renders"], ["photos", "Photos"], ["edits", "Edits"]] as const;
const pass = (r: Render, f: string) => f === "all" || (f === "fav" ? !!r.fav : f === "renders" ? !r.photo && !r.parentId : f === "photos" ? !!r.photo && !r.parentId : !!r.parentId);
export const titleOf = (r: Render) => r.name || (r.photo ? (r.parentId ? "Photo" : r.edit || "Photo") : STYLES.find((p) => p.id === r.styleId)?.name || "Render");
const subOf = (r: Render) => r.edit && r.parentId ? r.edit : r.photo && !r.parentId ? "photo"
  : `${r.site ? "Site photo" : LIGHTS.find((p) => p.id === r.lightId)?.name ?? ""}${!r.site && r.weatherId && r.weatherId !== "clear" ? ` · ${WEATHERS.find((p) => p.id === r.weatherId)?.name}` : ""}${r.parentId ? " · relit" : ""}`;

export function FilmRoll() {
  const s = useStore();
  const [armed, setArmed] = useState<string | null>(null); const [naming, setNaming] = useState<string | null>(null); const [present, setPresent] = useState(false);
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(null), 2500); return () => clearTimeout(t); }, [armed]);
  const list = s.renders.filter((r) => pass(r, s.rollFilter));
  return (
    <div className="filmroll">
      <div className="fr-title">Renders
        <span className="fr-filters">{FILTERS.map(([k, n]) => <button key={k} className={s.rollFilter === k ? "on" : ""} onClick={() => s.set({ rollFilter: k })}>{n}</button>)}</span>
        <button className="fr-present" onClick={() => setPresent(true)} disabled={!list.length} title="Full-screen review of the starred images (or of this list)"><Presentation size={13} /> Present</button>
      </div>
      <div className="fr-strip">
        <button className={`frame massing ${!s.viewing ? "on" : ""}`} onClick={() => s.set({ viewing: null })}>
          <Box size={20} /><span>Massing</span>
        </button>
        <button className="frame massing" onClick={() => importPhoto()} title="Bring in a photo of a real building to renovate it">
          <ImagePlus size={20} /><span>Photo</span>
        </button>
        {list.map((r) => (
          <button key={r.id} className={`frame ${s.viewing === r.id ? "on" : ""}`} onClick={() => s.set({ viewing: r.id, compare: 1, ghost: 0 })}>
            <img src={r.url} loading="lazy" draggable={false} />
            {naming === r.id ? (
              <input className="cap-in" autoFocus defaultValue={titleOf(r)} onClick={(e) => e.stopPropagation()}
                onBlur={(e) => { s.updateRender(r.id, { name: e.target.value.trim() || undefined }); setNaming(null); }}
                onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setNaming(null); e.stopPropagation(); }} />
            ) : (
              <span className="cap" onDoubleClick={(e) => { e.stopPropagation(); setNaming(r.id); }} title="Double-click to rename"><b>{titleOf(r)}</b><i>{subOf(r)}</i></span>
            )}
            <span className={`star ${r.fav ? "on" : ""}`} title={r.fav ? "Unstar" : "Star (Present shows the starred ones)"} onClick={(e) => { e.stopPropagation(); s.updateRender(r.id, { fav: !r.fav }); }}><Star size={11} /></span>
            <span className={`x ${armed === r.id ? "armed" : ""}`} title={armed === r.id ? "Click again to remove from the roll" : "Remove"} onClick={(e) => {
              e.stopPropagation();
              if (armed !== r.id) { setArmed(r.id); return; }
              setArmed(null); s.set({ renders: s.renders.filter((x) => x.id !== r.id), viewing: s.viewing === r.id ? null : s.viewing });
            }}>{armed === r.id ? "Remove?" : <X size={11} />}</span>
          </button>
        ))}
        {!list.length && <div className="fr-empty">{s.renders.length ? "Nothing here with this filter." : "Your renders will appear here."}</div>}
      </div>
      {present && <Present list={s.renders.some((r) => r.fav) ? s.renders.filter((r) => r.fav) : list} onClose={() => setPresent(false)} />}
    </div>
  );
}

/** Full-screen review: oldest first, arrows / click to step, Esc to leave. */
function Present({ list, onClose }: { list: Render[]; onClose: () => void }) {
  const items = [...list].reverse(); const [i, setI] = useState(0);
  const go = (d: number) => setI((x) => (x + d + items.length) % items.length);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); else if (e.key === "ArrowRight" || e.key === " ") go(1); else if (e.key === "ArrowLeft") go(-1); };
    window.addEventListener("keydown", k); document.documentElement.requestFullscreen?.().catch(() => {});
    return () => { window.removeEventListener("keydown", k); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
  }, []);
  const r = items[i];
  return (
    <div className="present" onClick={() => go(1)}>
      <img src={r.url} alt="" />
      <div className="pr-cap"><b>{titleOf(r)}</b><span>{subOf(r)}</span><em>{i + 1} / {items.length}</em></div>
      <button className="pr-nav l" onClick={(e) => { e.stopPropagation(); go(-1); }}><ChevronLeft size={26} /></button>
      <button className="pr-nav r" onClick={(e) => { e.stopPropagation(); go(1); }}><ChevronRight size={26} /></button>
      <button className="pr-x" onClick={(e) => { e.stopPropagation(); onClose(); }}><X size={20} /></button>
    </div>
  );
}
