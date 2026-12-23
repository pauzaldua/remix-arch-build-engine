/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Shared by Pro and Play: the lights of one image (day → night), and renders of the same shot (style comparisons).
import type { Render } from "../store";
const ORDER = ["dawn", "morning", "noon", "golden", "blue", "night"];
/** Weather / season of a day-to-night sequence. Empty = the image as it is (clear, its own season). */
export type Cond = { w?: string; se?: string };
export const isPlain = (c?: Cond) => !c || ((!c.w || c.w === "clear") && !c.se);
export const fits = (x: Render, c?: Cond) => (x.weatherId || "clear") === (c?.w || "clear") && (x.seasonId || "") === (c?.se || "");
/** The image + its own relights in one weather/season, ordered by time of day (an edit or a renovation is its own starting point).
 *  With the plain condition the image itself opens the sequence; with rain, snow, a season… only its relights count. */
export function looksOf(root: Render, renders: Render[], c?: Cond) {
  const vs = [root, ...renders.filter((x) => x.parentId === root.id && !x.edit)];
  const plain = isPlain(c);
  const out: Render[] = [];
  for (const l of ORDER) { const v = vs.filter((x) => x.lightId === l); const pick = plain ? (v.find((x) => x.id === root.id) ?? v.find((x) => fits(x))) : v.find((x) => x.id !== root.id && fits(x, c)); if (pick) out.push(pick); }
  if (plain && !out.some((x) => x.id === root.id)) out.unshift(root);
  return out;
}
/** Where a day-to-night sequence starts for the image being looked at. */
export const lightRoot = (r: Render, renders: Render[]) => { const p = r.parentId && !r.edit ? renders.find((x) => x.id === r.parentId) : null; return p ?? r; };
export const camKey = (r: Render) => r.camera.pos.map((x) => x.toFixed(1)).join(",") + "|" + (r.volumes?.length ?? 0);
/** Renders of the same massing from the same camera (one per style, newest first). */
export function sameShot(r: Render, renders: Render[]) {
  if (!r.volumes?.length || r.site) return [];
  const k = camKey(r); const seen = new Set<string>();
  return renders.filter((x) => !x.parentId && !x.photo && !x.site && x.volumes?.length && camKey(x) === k).filter((x) => (seen.has(x.styleId) ? false : (seen.add(x.styleId), true)));
}

/** The conditions offered next to day → night: a few weathers and the four seasons. */
export const COND_W = [["clear", "Clear"], ["rain", "Rain"], ["snow", "Snow"], ["fog", "Fog"], ["storm", "Storm"]] as const;
export const COND_SE = [["", "As is"], ["spring", "Spring"], ["summer", "Summer"], ["autumn", "Autumn"], ["winter", "Winter"]] as const;
export const condName = (c?: Cond) => isPlain(c) ? "Clear" : [COND_W.find((x) => x[0] === (c?.w || "clear") && x[0] !== "clear")?.[1], COND_SE.find((x) => x[0] === c?.se && x[0])?.[1]].filter(Boolean).join(" · ");
/** How many relight calls the sequence still needs in this condition. */
export const missingLooks = (root: Render, renders: Render[], c?: Cond) => isPlain(c) ? Math.max(0, 3 - looksOf(root, renders).length) : Math.max(0, 3 - looksOf(root, renders, c).length);
