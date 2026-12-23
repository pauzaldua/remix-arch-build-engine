/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Build Engine Play <-> Pro: switch apps and carry over what you are working on.
import { useStore, type Render, type Tab } from "./store";
import { readLocalProject, safeGetLocal } from "./lib/localStore";

export type AppId = "play" | "pro";
/** Play has its own project; Pro carries over to / from whichever project is open there. */
const projectOf = (a: AppId) => (a === "play" ? "lab" : safeGetLocal("abe_project") || "default");

/** The render, its ancestors and everything made from the same root (relights, edits, renovations). */
function family(all: Render[], id: string) {
  const by = new Map(all.map((r) => [r.id, r]));
  const root = (r: Render): Render => (r.parentId && by.get(r.parentId) ? root(by.get(r.parentId)!) : r);
  const start = by.get(id); if (!start) return [];
  const top = root(start).id;
  return all.filter((r) => root(r).id === top);
}
/** Copy a render family from the other app's project into this one (entries only; files stay where they are). */
export async function bring(from: AppId, id: string) {
  const pid = projectOf(from);
  const p: any = (await readLocalProject(pid)) ?? (await fetch(`/api/project/${encodeURIComponent(pid)}`).then((r) => r.json()).catch(() => null));
  if (!p) return null;
  if (id === "massing") return { volumes: p.volumes ?? [], lastPose: p.lastPose ?? null, aspect: p.aspect, styleId: p.styleId, site: p.site };
  const fam = family(p.renders ?? [], id); if (!fam.length) return null;
  useStore.setState((s) => { const have = new Set(s.renders.map((r) => r.id)); return { renders: [...fam.filter((r) => !have.has(r.id)), ...s.renders] }; });
  return { render: fam.find((r) => r.id === id)! };
}

/* ---------- which Play mode / Pro tab fits ---------- */
export const PRO_TAB: Record<string, Tab> = { reality: "Style", lot: "Style", inside: "Cutaway", room: "Renovate", materials: "Renovate", light: "Scene", move: "Motion", styles: "Style" };
export function playModeFor(tab: Tab, r?: Render) {
  if (!r) return "reality";
  if (tab === "Cutaway" && r.volumes?.length) return "inside";
  if (tab === "Motion") return "move";
  if (tab === "Renovate") return r.parts && !r.edit?.startsWith("Renovated") ? "materials" : "room";
  if (tab === "Scene" && !r.photo) return "light";
  if (r.site) return "lot";
  if (r.photo) return "room";
  return "reality";
}

/** Go to Play: the mode that fits what Pro shows, with that render (or the massing) carried over. */
export function goPlay() {
  const s = useStore.getState(); const r = s.renders.find((x) => x.id === s.viewing);
  const mode = playModeFor(s.tab, r);
  location.href = `/lab/#/${mode}?from=pro&take=${r ? r.id : "massing"}`;
}
/** Go to Pro: the tab that fits the Play mode, with the current render (or the boxes) carried over. */
export function goPro(mode: string | null, current: string | null, extra: Record<string, string> = {}) {
  if (!mode || mode === "home") { location.href = "/?app=pro"; return; }
  const q = new URLSearchParams({ app: "pro", from: "play", take: current ?? "massing", tab: current ? PRO_TAB[mode] ?? "Style" : "Massing" });
  for (const [k, v] of Object.entries(extra)) if (v) q.set(k, v);
  location.href = `/?${q}`;
}

export function AppSwitch({ current, onPick }: { current: AppId; onPick: (a: AppId) => void }) {
  return (
    <div className="appswitch" title="Switch app: what you're working on comes with you">
      {(["play", "pro"] as const).map((a) => <button key={a} className={a === current ? "on" : ""} onClick={() => a !== current && onPick(a)}>{a === "play" ? "Play" : "Pro"}</button>)}
    </div>
  );
}
