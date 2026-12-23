/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// 2.5D camera moves: the render is split into a back layer (the scene with the building removed) and a front layer
// (the building, cut out with the massing mask). Each layer is a mesh displaced by its AI depth map, seen through
// a camera with the render's exact field of view, so at rest it reproduces the render pixel for pixel.
import * as THREE from "three";
import { aspectValue } from "../../shared/presets";
import type { Move, MotionSet, Render, Volume } from "../store";
import { volumeMatrix } from "./capture";
import { shapeGeometry } from "./shapes";
import { renderCamera } from "./cut";
import { loadImage, morph } from "./layers";

export const GW = 320; // mesh columns

/** Depth image → grid of (gw+1)×(gh+1) values in 0..1 (1 = near). */
export async function depthGrid(url: string, gw: number, gh: number) {
  const im = await loadImage(url);
  const c = document.createElement("canvas"); c.width = gw + 1; c.height = gh + 1;
  const x = c.getContext("2d")!; x.filter = "blur(0.6px)"; x.drawImage(im, 0, 0, gw + 1, gh + 1);
  const d = x.getImageData(0, 0, gw + 1, gh + 1).data, o = new Float32Array((gw + 1) * (gh + 1));
  for (let i = 0; i < o.length; i++) o[i] = (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 765;
  return o;
}

/** Mask (any res) → grid res, nearest. */
export function maskGrid(m: Uint8Array, mw: number, mh: number, gw: number, gh: number) {
  const o = new Uint8Array((gw + 1) * (gh + 1));
  for (let j = 0; j <= gh; j++) for (let i = 0; i <= gw; i++)
    o[j * (gw + 1) + i] = m[Math.min(mh - 1, Math.round(j / gh * (mh - 1))) * mw + Math.min(mw - 1, Math.round(i / gw * (mw - 1)))];
  return o;
}

/** Fit back-layer depth to the front depth outside the building (each AI depth map has its own scale). */
export function calibrate(back: Float32Array, front: Float32Array, outside: Uint8Array) {
  let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (let i = 0; i < back.length; i++) if (outside[i]) { const x = back[i], y = front[i]; n++; sx += x; sy += y; sxx += x * x; sxy += x * y; }
  if (n < 100) return back;
  const a = (n * sxy - sx * sy) / Math.max(1e-6, n * sxx - sx * sx), b = (sy - a * sx) / n;
  if (!(a > 0.2 && a < 5)) return back;
  return back.map((v) => Math.min(1, Math.max(0, a * v + b)));
}

/** Exact disparity (1/view-z) of the massing from the render camera at every grid vertex; 0 = no hit. */
export function massingDisparity(r: Render, vols: Volume[], gw: number, gh: number) {
  const cam = renderCamera(r); cam.updateMatrixWorld();
  const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const meshes = vols.map((v) => { const m = new THREE.Mesh(shapeGeometry(v), mat); m.applyMatrix4(volumeMatrix(v)); m.updateMatrixWorld(); return m; });
  const rc = new THREE.Raycaster(), o = new Float32Array((gw + 1) * (gh + 1)), nd = new THREE.Vector2(), q = new THREE.Vector3();
  for (let j = 0; j <= gh; j++) for (let i = 0; i <= gw; i++) {
    nd.set(i / gw * 2 - 1, 1 - j / gh * 2); rc.setFromCamera(nd, cam);
    const hit = rc.intersectObjects(meshes, false)[0];
    if (hit) { q.copy(hit.point).applyMatrix4(cam.matrixWorldInverse); o[j * (gw + 1) + i] = 1 / Math.max(1e-3, -q.z); }
  }
  return o;
}

/** Map massing disparity into the AI depth's units (linear fit where both exist), fill misses inside the mask from neighbours. */
export function massingDepth(geo: Float32Array, ai: Float32Array, mask: Uint8Array, gw: number, gh: number) {
  let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (let i = 0; i < geo.length; i++) if (geo[i] > 0 && mask[i]) { const x = geo[i], y = ai[i]; n++; sx += x; sy += y; sxx += x * x; sxy += x * y; }
  if (n < 50) return null;
  let a = (n * sxy - sx * sy) / Math.max(1e-12, n * sxx - sx * sx), b = (sy - a * sx) / n;
  if (!(a > 0)) { a = sy / sx; b = 0; }
  const W = gw + 1, H = gh + 1; let d = new Float32Array(geo.length).fill(-1);
  for (let i = 0; i < geo.length; i++) if (geo[i] > 0) d[i] = Math.min(1, Math.max(0, a * geo[i] + b));
  for (let it = 0; it < 12; it++) { // grow into mask pixels the massing misses (roof furniture, silhouettes)
    const nx = d.slice(); let changed = false;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const k = j * W + i; if (d[k] >= 0 || !mask[k]) continue; let m = -1;
      if (i > 0) m = Math.max(m, d[k - 1]); if (i < W - 1) m = Math.max(m, d[k + 1]); if (j > 0) m = Math.max(m, d[k - W]); if (j < H - 1) m = Math.max(m, d[k + W]);
      if (m >= 0) { nx[k] = m; changed = true; }
    }
    d = nx; if (!changed) break;
  }
  for (let i = 0; i < d.length; i++) if (d[i] < 0) d[i] = ai[i];
  return d;
}

/** Box blur of a depth grid: turns depth steps inside the building into short ramps (bend instead of tear). */
export function blurGrid(dep: Float32Array, gw: number, gh: number, r: number) {
  const W = gw + 1, H = gh + 1, t = new Float32Array(dep.length), o = new Float32Array(dep.length);
  for (let j = 0; j < H; j++) { let acc = 0, n = 0; for (let i = -r; i < W + r; i++) {
    if (i + r < W && i + r >= 0) { acc += dep[j * W + i + r]; n++; }
    if (i - r - 1 >= 0 && i - r - 1 < W) { acc -= dep[j * W + i - r - 1]; n--; }
    if (i >= 0 && i < W) t[j * W + i] = acc / n; } }
  for (let i = 0; i < W; i++) { let acc = 0, n = 0; for (let j = -r; j < H + r; j++) {
    if (j + r < H && j + r >= 0) { acc += t[(j + r) * W + i]; n++; }
    if (j - r - 1 >= 0 && j - r - 1 < H) { acc -= t[(j - r - 1) * W + i]; n--; }
    if (j >= 0 && j < H) o[j * W + i] = acc / n; } }
  return o;
}

/** Push near depth outwards inside the (grown) building mask so silhouette pixels sit on the building, not behind it. */
export function nearDilate(dep: Float32Array, mask: Uint8Array, gw: number, gh: number, r: number) {
  const W = gw + 1, H = gh + 1, o = dep.slice();
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i; if (!mask[k]) continue; let m = dep[k];
    for (let y = Math.max(0, j - r); y <= Math.min(H - 1, j + r); y++) for (let x = Math.max(0, i - r); x <= Math.min(W - 1, i + r); x++) m = Math.max(m, dep[y * W + x]);
    o[k] = m;
  }
  return o;
}

const ZN = 1;
const zOf = (d: number, zf: number) => 1 / (d / ZN + (1 - d) / zf); // depth maps read as disparity

export function layerGeometry(dep: Float32Array, gw: number, gh: number, fov: number, aspect: number, zf: number) {
  const g = new THREE.PlaneGeometry(1, 1, gw, gh);
  const p = g.attributes.position as THREE.BufferAttribute, uv = g.attributes.uv as THREE.BufferAttribute;
  const ty = Math.tan(THREE.MathUtils.degToRad(fov) / 2), tx = ty * aspect;
  for (let j = 0; j <= gh; j++) for (let i = 0; i <= gw; i++) {
    const k = j * (gw + 1) + i, z = zOf(dep[k], zf);
    p.setXYZ(k, (i / gw * 2 - 1) * tx * z, (1 - j / gh * 2) * ty * z, -z);
    uv.setXY(k, i / gw, 1 - j / gh);
  }
  p.needsUpdate = true; g.computeBoundingSphere(); return g;
}

export const MOVES: { key: Move; label: string }[] = [
  { key: "push", label: "Push in" }, { key: "orbit", label: "Orbit" }, { key: "truck", label: "Truck" },
  { key: "crane", label: "Crane" }, { key: "rise", label: "Rise & push" },
];

/** Camera pose for normalised time p (0..1, already eased). Pivot = focus distance in scene units. */
export function poseAt(cam: THREE.PerspectiveCamera, move: Move, amt: number, p: number, pivot: number) {
  const P = new THREE.Vector3(0, 0, -pivot), s = p - 0.5;
  cam.up.set(0, 1, 0);
  switch (move) {
    case "push": cam.position.set(0, 0, -0.14 * amt * p); cam.lookAt(0, 0, -100); break;
    case "orbit": { const a = THREE.MathUtils.degToRad(3.5 * amt) * s * 2; cam.position.set(Math.sin(a) * pivot, 0, -pivot + Math.cos(a) * pivot); cam.lookAt(P); break; }
    case "truck": cam.position.set(0.07 * amt * s * 2, 0, 0); cam.lookAt(0.07 * amt * s * 2, 0, -100); break;
    case "crane": cam.position.set(0, 0.06 * amt * s * 2, 0); cam.lookAt(P); break;
    case "rise": cam.position.set(0.025 * amt * s * 2, 0.05 * amt * p, -0.1 * amt * p); cam.lookAt(P); break;
  }
}

export const OVERSCAN = 1.1;
export const ease = (t: number) => t * t * (3 - 2 * t);

export interface MotionAssets {
  aspect: number; fov: number; gw: number; gh: number;
  mode: "loop" | "stages" | "looks";
  back: { imgs: CanvasImageSource[]; dep: Float32Array };   // one per look (loop / stages: one)
  front: { dep: Float32Array; deps?: Float32Array[]; frames: HTMLCanvasElement[] }; // looks: one per look; stages: one per stage after the plot; deps: per-frame depth (renovations that change the silhouette)
  pivot: number;
}

/** Front image with alpha = mask (feathered). */
export function cutout(src: CanvasImageSource, mask: HTMLCanvasElement, W: number, H: number) {
  const c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d")!;
  x.drawImage(mask, 0, 0, W, H); x.globalCompositeOperation = "source-in"; x.drawImage(src, 0, 0, W, H); return c;
}

export function growMask(m: Uint8Array, w: number, h: number, r: number) { return r ? morph(m, w, h, r, true) : m; }
export function union(a: Uint8Array, b: Uint8Array) { const o = new Uint8Array(a.length); for (let i = 0; i < a.length; i++) o[i] = a[i] | b[i]; return o; }

export function renderAspect(r: Render) { return aspectValue(r.aspect); }

/** A playable three.js scene for a set of assets. */
export class MotionPlayer {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); cam: THREE.PerspectiveCamera;
  backs: THREE.Mesh[] = []; fronts: THREE.Mesh[] = []; texs: THREE.Texture[] = [];
  constructor(public canvas: HTMLCanvasElement, public a: MotionAssets, public set: MotionSet) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene.background = new THREE.Color(0xf3f2f5);
    const fovO = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(a.fov) / 2) / OVERSCAN));
    this.cam = new THREE.PerspectiveCamera(fovO, a.aspect, 0.01, 1000);
    const tex = (img: CanvasImageSource) => { const t = new THREE.Texture(img as any); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true; this.texs.push(t); return t; };
    const bg = layerGeometry(a.back.dep, a.gw, a.gh, a.fov, a.aspect, set.depth);
    a.back.imgs.forEach((img, i) => {
      // first back layer writes depth; later looks blend on the same surface (LessEqual) so they never z-fight
      const m = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ map: tex(img), transparent: i > 0, depthWrite: i === 0, depthFunc: i ? THREE.LessEqualDepth : THREE.LessDepth, opacity: i ? 0 : 1 }));
      m.renderOrder = i; this.scene.add(m); this.backs.push(m);
    });
    const geos = new Map<Float32Array, THREE.BufferGeometry>();
    const geoOf = (d: Float32Array) => { if (!geos.has(d)) geos.set(d, layerGeometry(d, a.gw, a.gh, a.fov, a.aspect, set.depth)); return geos.get(d)!; };
    for (const [fi, f] of a.front.frames.entries()) {
      const m = new THREE.Mesh(geoOf(a.front.deps?.[fi] ?? a.front.dep), new THREE.MeshBasicMaterial({ map: tex(f), transparent: true, depthTest: false, depthWrite: false, opacity: 0 }));
      m.renderOrder = 100 + this.fronts.length; this.scene.add(m); this.fronts.push(m);
    }
  }
  size(w: number, h: number) { this.renderer.setPixelRatio(1); this.renderer.setSize(w, h, false); }
  /** t in 0..1 over one clip. Loop clips go there and back; stage / look clips play once and hold. */
  frame(t: number) {
    const { move, amount } = this.set; const op = (m: THREE.Mesh, v: number) => ((m.material as THREE.MeshBasicMaterial).opacity = Math.min(1, Math.max(0, v)));
    if (this.a.mode === "stages") {
      poseAt(this.cam, move, amount, ease(Math.min(1, t)), this.a.pivot);
      const steps = this.fronts.length + 1, sPos = Math.min(steps - 1, t * steps * 1.08); // hold the finished building at the end
      this.fronts.forEach((m, i) => op(m, (sPos - (i + 1) + 0.35) / 0.35));
    } else if (this.a.mode === "looks") {
      poseAt(this.cam, move, amount, ease(Math.min(1, t)), this.a.pivot);
      const n = this.backs.length, u = Math.min(1, Math.max(0, (t - 0.1) / 0.8)) * (n - 1); // hold first and last look
      this.backs.forEach((m, i) => i && op(m, u - i + 1));
      // a look's cut-out fades in over the previous one; once it's fully in, the previous one fades out (outlines can differ: a renovation may be lower or higher)
      this.fronts.forEach((m, i) => op(m, Math.min(i ? u - i + 1 : 1, 1 - (u - (i + 1)) / 0.3)));
    } else {
      poseAt(this.cam, move, amount, 0.5 - 0.5 * Math.cos(t * Math.PI * 2), this.a.pivot);
      this.fronts.forEach((m) => op(m, 1));
    }
    this.renderer.render(this.scene, this.cam);
  }
  dispose() { this.texs.forEach((t) => t.dispose()); this.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); }); this.renderer.dispose(); }
}
