/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Auto camera match: photo -> lines -> vanishing points -> lens / pitch / yaw, then placement helpers.
import * as THREE from "three";
import { useStore, heightOf } from "../store";
import { aspectValue } from "../../shared/presets";
import { detectSegments, solveCamera, type Solve } from "./camsolve";
import { gateRect, gateCamera } from "./capture";
import { getPose, setPose, view } from "./view";

export interface MatchInfo { solve: Solve; showLines: boolean; note?: string }

const fovViewport = (fovGate: number, gateH: number) =>
  (2 * Math.atan(Math.tan((fovGate * Math.PI) / 360) * (view.size.h / gateH)) * 180) / Math.PI;
const fovGateOf = (fovView: number, gateH: number) =>
  (2 * Math.atan(Math.tan((fovView * Math.PI) / 360) * (gateH / view.size.h)) * 180) / Math.PI;

/** Where the volumes are (their footprint centre), so the camera can be placed to look at them. */
function massingCentre(): THREE.Vector3 {
  const s = useStore.getState(); const sel = s.volumes.find((v) => v.id === s.selected);
  const vs = sel ? [sel] : s.volumes; if (!vs.length) return new THREE.Vector3();
  const c = vs.reduce((a, v) => a.add(new THREE.Vector3(v.x, 0, v.z)), new THREE.Vector3()).multiplyScalar(1 / vs.length);
  return c;
}

export async function autoMatch(height = 1.7) {
  const s = useStore.getState(); if (!s.site) return;
  const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = bad; i.src = s.site!.url; });
  // analyse exactly what the frame shows (photo cropped like object-fit: cover)
  const a = aspectValue(s.aspect), W = a >= 1 ? 900 : Math.round(900 * a), H = a >= 1 ? Math.round(900 / a) : 900;
  const c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d")!;
  const k = Math.max(W / img.naturalWidth, H / img.naturalHeight), w = img.naturalWidth * k, h = img.naturalHeight * k;
  x.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
  const px = x.getImageData(0, 0, W, H).data, gray = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) gray[i] = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];
  const solve = solveCamera(detectSegments(gray, W, H), W, H);
  if (!solve.dirs.length) { useStore.getState().set({ match: { solve, showLines: true, note: solve.reason }, error: solve.reason ?? "Auto match failed" }); return; }
  // camera at `height`, looking along the solved forward direction (world X follows the main building lines)
  const g = gateRect(view.size.w, view.size.h, s.aspect);
  const F = new THREE.Vector3(...solve.forward).normalize();
  const pos = new THREE.Vector3(0, height, 0);
  // drop the massing in front of the camera: where the ray through the lower-middle of the frame meets the ground
  let pose = { pos: [pos.x, pos.y, pos.z] as [number, number, number], target: [pos.x + F.x * 30, pos.y + F.y * 30, pos.z + F.z * 30] as [number, number, number], fov: fovViewport(solve.fovV, g.h) };
  const G = groundAt(pose, 0.5, 0.66) ?? new THREE.Vector3(F.x * 25, 0, F.z * 25);
  const T = massingCentre(), d = T.clone().sub(G);
  pose = { ...pose, pos: [pose.pos[0] + d.x, pose.pos[1], pose.pos[2] + d.z], target: [pose.target[0] + d.x, pose.target[1], pose.target[2] + d.z] };
  setPose(pose);
  const note = solve.reason ?? (Math.abs(solve.roll) > 1.5 ? `The photo is tilted ${solve.roll.toFixed(1)}°; the 3D camera can't roll, so straighten the photo for a perfect match.` : undefined);
  useStore.getState().set({ lastPose: pose, match: { solve, showLines: true, note }, placing: true, camLock: false });
}

/** Ground point (y = 0) under a point of the render frame (u, v in 0..1). */
export function groundAt(pose = getPose(), u: number, v: number) {
  if (!pose) return null; const s = useStore.getState();
  const g = gateRect(view.size.w, view.size.h, s.aspect);
  const cam = gateCamera(pose, view.size.h, g.h, s.aspect);
  const ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(u * 2 - 1, -(v * 2 - 1)), cam);
  const hit = new THREE.Vector3(); return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit) ? hit : null;
}

/** Click on the photo: slide the camera so that ground point lands under the selected volume (or the massing). */
export function placeAt(u: number, v: number) {
  const p = getPose(); const G = groundAt(p, u, v); if (!p || !G) return;
  const d = massingCentre().sub(G);
  const n = { ...p, pos: [p.pos[0] + d.x, p.pos[1], p.pos[2] + d.z] as [number, number, number], target: [p.target[0] + d.x, p.target[1], p.target[2] + d.z] as [number, number, number] };
  setPose(n); useStore.getState().set({ lastPose: n });
}

/** Click on the photo = where the FRONT of the building meets the ground: the massing is set behind that point
 *  (kept square to the street). Used by Play's "Build on My Lot" and Pro's "front edge" placement. */
export function placeFrontAt(u: number, v: number) {
  const p = getPose(); const G = groundAt(p, u, v); const s = useStore.getState(); if (!p || !G) return;
  const sel = s.volumes.find((x) => x.id === s.selected); const vs = sel ? [sel] : s.volumes; if (!vs.length) return;
  let dx = G.x - p.pos[0], dz = G.z - p.pos[2]; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
  const reach = Math.max(...vs.map((v) => Math.max(v.w, v.d))) / 2;
  const c = massingCentre(), cx = G.x + dx * reach, cz = G.z + dz * reach;
  const n = { ...p, pos: [p.pos[0] + c.x - cx, p.pos[1], p.pos[2] + c.z - cz] as [number, number, number], target: [p.target[0] + c.x - cx, p.target[1], p.target[2] + c.z - cz] as [number, number, number] };
  setPose(n); s.set({ lastPose: n });
}

/** Horizon height in the frame (0 top .. 1 bottom) for the current camera, and setting it by dragging. */
export function horizonV() {
  const p = getPose(); if (!p) return null; const s = useStore.getState();
  const g = gateRect(view.size.w, view.size.h, s.aspect); const fov = fovGateOf(p.fov, g.h);
  const dir = new THREE.Vector3(...p.target).sub(new THREE.Vector3(...p.pos)).normalize();
  const pitch = Math.asin(dir.y), f = 0.5 / Math.tan((fov * Math.PI) / 360);
  return 0.5 + Math.tan(pitch) * f;
}
export function setHorizonV(v: number) {
  const p = getPose(); if (!p) return; const s = useStore.getState();
  const g = gateRect(view.size.w, view.size.h, s.aspect); const fov = fovGateOf(p.fov, g.h);
  const f = 0.5 / Math.tan((fov * Math.PI) / 360), pitch = Math.atan((v - 0.5) / f);
  const P = new THREE.Vector3(...p.pos), dir = new THREE.Vector3(...p.target).sub(P); const dist = dir.length();
  const yaw = Math.atan2(dir.x, dir.z), hdist = Math.cos(pitch) * dist;
  const t = P.clone().add(new THREE.Vector3(Math.sin(yaw) * hdist, Math.sin(pitch) * dist, Math.cos(yaw) * hdist));
  const n = { ...p, target: [t.x, t.y, t.z] as [number, number, number] }; setPose(n); useStore.getState().set({ lastPose: n });
}
export { heightOf };
