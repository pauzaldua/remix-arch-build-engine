/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Site photo upload + camera helpers (lock, focal length, horizon, saved cameras)
import { useStore, type SavedCamera } from "../store";
import { nearestAspect } from "../../shared/presets";
import { getPose, setPose } from "./view";

export async function loadSiteFile(file: File) {
  const src = await new Promise<string>((ok, bad) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = bad; r.readAsDataURL(file); });
  const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = src; });
  const k = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement("canvas"); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  const dataUrl = c.toDataURL("image/jpeg", 0.86);
  useStore.getState().set({ site: { url: dataUrl, name: file.name, w: c.width, h: c.height, opacity: 1, show: true }, aspect: nearestAspect(c.width / c.height) as any, viewing: null, gridOpacity: 0.6 });
}

export function pickSiteFile() {
  const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*";
  inp.onchange = () => { const f = inp.files?.[0]; if (f) loadSiteFile(f).catch((e) => useStore.getState().set({ error: String(e.message || e) })); };
  inp.click();
}

/* focal length (35 mm equivalent, 24 mm sensor height) <-> vertical fov */
export const fovToMm = (fov: number) => 12 / Math.tan((fov * Math.PI) / 360);
export const mmToFov = (mm: number) => (2 * Math.atan(12 / mm) * 180) / Math.PI;

export function setFov(fov: number) { const p = getPose(); if (!p) return; const n = { ...p, fov }; setPose(n); useStore.getState().set({ lastPose: n }); }
export function setHeight(y: number) {
  const p = getPose(); if (!p) return; const d = y - p.pos[1];
  const n = { ...p, pos: [p.pos[0], y, p.pos[2]] as [number, number, number], target: [p.target[0], p.target[1] + d, p.target[2]] as [number, number, number] };
  setPose(n); useStore.getState().set({ lastPose: n });
}
export function levelHorizon() {
  const p = getPose(); if (!p) return; const n = { ...p, target: [p.target[0], p.pos[1], p.target[2]] as [number, number, number] };
  setPose(n); useStore.getState().set({ lastPose: n });
}
export function saveCamera() {
  const s = useStore.getState(); const p = getPose(); if (!p) return;
  const cam: SavedCamera = { id: Math.random().toString(36).slice(2, 9), name: `Camera ${s.cameras.length + 1}`, pose: p, aspect: s.aspect, site: s.site };
  s.set({ cameras: [...s.cameras, cam] });
}
export function goCamera(c: SavedCamera) {
  setPose(c.pose); useStore.getState().set({ lastPose: c.pose, aspect: c.aspect, site: c.site ?? null, viewing: null });
}
