/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Cutaways driven by the massing: every mask is rendered from the exact render camera, so the model is told
// precisely where to cut, and only the cut volume's pixels are ever replaced (background locked to one plate).
import * as THREE from "three";
import { aspectValue } from "../../shared/presets";
import { heightOf, type Render, type Volume } from "../store";
import { volumeMatrix, gridLines } from "./capture";
import { shapeGeometry, shapeEdges, levelled, cutKind } from "./shapes";
import { loadImage, morph } from "./layers";

export const MASK_W = 1024;
let R: THREE.WebGLRenderer | null = null, G: THREE.WebGLRenderer | null = null;

export function renderCamera(r: Render) {
  const cam = new THREE.PerspectiveCamera(r.capFov, aspectValue(r.aspect), 0.5, 3000);
  cam.position.set(...r.camera.pos); cam.lookAt(new THREE.Vector3(...r.camera.target)); cam.updateProjectionMatrix();
  return cam;
}
const basic = (c: number, side: THREE.Side = THREE.FrontSide) => new THREE.MeshBasicMaterial({ color: c, side });
const unitBox = new THREE.BoxGeometry(1, 1, 1);

/** Walls of a volume from y=0 to `top` (open top) + floor plate at `floorY`, in the volume's frame. */
function openBox(v: Volume, top: number, floorY: number, wallMat: THREE.Material, floorMat: THREE.Material, rimMat: THREE.Material) {
  const g = new THREE.Group();
  const rot = new THREE.Euler(0, THREE.MathUtils.degToRad(v.rot), 0);
  g.position.set(v.x, v.y0, v.z); g.rotation.copy(rot);
  const hw = v.w / 2, hd = v.d / 2;
  const wall = (w: number, x: number, z: number, ry: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, top), wallMat); m.position.set(x, top / 2, z); m.rotation.y = ry; g.add(m);
  };
  wall(v.w, 0, -hd, 0); wall(v.w, 0, hd, Math.PI); wall(v.d, hw, 0, -Math.PI / 2); wall(v.d, -hw, 0, Math.PI / 2);
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(v.w, v.d), floorMat); fl.rotation.x = -Math.PI / 2; fl.position.y = floorY + 0.01; g.add(fl);
  const t = Math.min(0.35, v.w * 0.04), ring = new THREE.Shape();
  ring.moveTo(-hw, -hd); ring.lineTo(hw, -hd); ring.lineTo(hw, hd); ring.lineTo(-hw, hd); ring.lineTo(-hw, -hd);
  const hole = new THREE.Path(); hole.moveTo(-hw + t, -hd + t); hole.lineTo(-hw + t, hd - t); hole.lineTo(hw - t, hd - t); hole.lineTo(hw - t, -hd + t); hole.lineTo(-hw + t, -hd + t);
  ring.holes.push(hole);
  const rim = new THREE.Mesh(new THREE.ShapeGeometry(ring), rimMat); rim.rotation.x = -Math.PI / 2; rim.position.y = top; g.add(rim);
  return g;
}

/** Footprint of a volume as a world-space polygon (4 corners). */
function footprint(v: Volume) {
  const a = THREE.MathUtils.degToRad(v.rot), c = Math.cos(a), sn = Math.sin(a);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => { const lx = (x * v.w) / 2, lz = (z * v.d) / 2; return [v.x + lx * c + lz * sn, v.z - lx * sn + lz * c]; });
}
function overlaps(a: Volume, b: Volume) { // separating-axis test on the two rectangles, shrunk a little so touching ≠ resting
  const A = footprint({ ...a, w: a.w * 0.96, d: a.d * 0.96 }), B = footprint({ ...b, w: b.w * 0.96, d: b.d * 0.96 });
  for (const P of [A, B]) for (let i = 0; i < 4; i++) {
    const [x1, z1] = P[i], [x2, z2] = P[(i + 1) % 4], nx = z2 - z1, nz = x1 - x2;
    const pa = A.map(([x, z]) => x * nx + z * nz), pb = B.map(([x, z]) => x * nx + z * nz);
    if (Math.max(...pa) < Math.min(...pb) || Math.max(...pb) < Math.min(...pa)) return false;
  }
  return true;
}
/** Volumes resting on top of the target, directly or through others (dome on drum on hall). */
export function ridersOf(vols: Volume[], targetId: string) {
  const out = new Set<string>(); let frontier = [vols.find((v) => v.id === targetId)!];
  while (frontier.length) {
    const next: Volume[] = [];
    for (const base of frontier) {
      const top = base.y0 + base.floors * base.floorH;
      for (const v of vols) if (v.id !== targetId && !out.has(v.id) && Math.abs(v.y0 - top) < 0.3 && overlaps(base, v)) { out.add(v.id); next.push(v); }
    }
    frontier = next;
  }
  return out;
}

export interface CutMasks { w: number; h: number; region: Uint8Array; exposed: Uint8Array }
/** keep = null → whole volume. Otherwise the volume cut so `keep` floors remain, the top one exposed as a plan cut. */
export function cutMasks(r: Render, vols: Volume[], targetId: string, keep: number | null): CutMasks {
  const W = MASK_W, H = Math.round(MASK_W / aspectValue(r.aspect));
  R ??= new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
  R.setPixelRatio(1); R.setSize(W, H, false); R.outputColorSpace = THREE.LinearSRGBColorSpace;
  const sc = new THREE.Scene(); sc.background = new THREE.Color(0, 0, 0);
  const t = levelled(vols.find((v) => v.id === targetId)!);
  const riders = ridersOf(vols, targetId);
  for (const v of vols) {
    if (v.id === targetId || riders.has(v.id)) continue;
    const m = new THREE.Mesh(shapeGeometry(v), basic(0x0000ff, THREE.DoubleSide)); m.applyMatrix4(volumeMatrix(v)); sc.add(m); // occluders
  }
  // volumes resting on the target (a pediment on its columns, a dome on its drum) belong to it: whole → shown with it,
  // cut → removed with the part above the cut (so nothing floats)
  if (keep === null || keep >= t.floors) for (const v of [t, ...vols.filter((x) => riders.has(x.id))]) { const m = new THREE.Mesh(shapeGeometry(v), basic(0xff0000, THREE.DoubleSide)); m.applyMatrix4(volumeMatrix(v)); sc.add(m); }
  else if ((t.shape ?? "box") === "box") {
    const floorY = (keep - 1) * t.floorH, top = floorY + Math.min(1.2, t.floorH * 0.4);
    sc.add(openBox(t, top, floorY, basic(0xff0000, THREE.DoubleSide), basic(0x00ff00, THREE.DoubleSide), basic(0xff0000, THREE.DoubleSide)));
  } else {
    // any other shape: clip it horizontally. Outside faces = red, inside faces seen through the cut = green (exposed:
    // the floor plan of a round tower, the inside of a dome, or the solid section of a column)
    const cutY = t.y0 + (cutKind(t) === "floors" ? (keep - 1) * t.floorH + Math.min(1.2, t.floorH * 0.4) : (keep - 0.5) * t.floorH);
    const plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), cutY);
    // polygon offset: where the target touches a neighbour (dome on its drum) the target wins, no z-fighting speckles
    const po = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 };
    const out = new THREE.MeshBasicMaterial({ color: 0xff0000, side: THREE.FrontSide, clippingPlanes: [plane], ...po });
    const inn = new THREE.MeshBasicMaterial({ color: 0x00ff00, side: THREE.BackSide, clippingPlanes: [plane], ...po });
    for (const mat of [out, inn]) { const m = new THREE.Mesh(shapeGeometry(t), mat); m.applyMatrix4(volumeMatrix(t)); sc.add(m); }
    if (cutKind(t) === "floors") { // the cut floor plate of a round tower / courtyard block
      const slab = new THREE.Mesh(shapeGeometry(t), new THREE.MeshBasicMaterial({ color: 0x00ff00, side: THREE.DoubleSide }));
      const fy = t.y0 + (keep - 1) * t.floorH;
      slab.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(t.x, fy + 0.05, t.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, THREE.MathUtils.degToRad(t.rot), 0)), new THREE.Vector3(t.w * 0.995, 0.1, t.d * 0.995)));
      sc.add(slab);
    }
  }
  R.localClippingEnabled = true;
  R.render(sc, renderCamera(r));
  const c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d")!; x.drawImage(R.domElement, 0, 0);
  const d = x.getImageData(0, 0, W, H).data, region = new Uint8Array(W * H), exposed = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    const rr = d[i * 4], gg = d[i * 4 + 1];
    if (rr > 128 && gg < 128) region[i] = 1;
    if (gg > 128 && rr < 128) { region[i] = 1; exposed[i] = 1; }
  }
  return { w: W, h: H, region, exposed };
}

/** Gray-box cutaway guide (same look as the render input): target's camera-facing walls removed, slabs drawn. */
export function dollhouseGuide(r: Render, vols: Volume[], targetId: string) {
  const a = aspectValue(r.aspect), W = 1024, H = Math.round(1024 / a);
  G ??= new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  G.setPixelRatio(1); G.setSize(W, H, false); G.outputColorSpace = THREE.SRGBColorSpace;
  const sc = new THREE.Scene(); sc.background = new THREE.Color().setRGB(236 / 255, 236 / 255, 233 / 255, THREE.SRGBColorSpace);
  sc.add(gridLines()); sc.add(new THREE.HemisphereLight(0xffffff, 0x8a8a86, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(40, 80, 30); sc.add(sun);
  const clay = new THREE.MeshLambertMaterial({ color: 0xbdbdbd }), line = new THREE.LineBasicMaterial({ color: 0x464646 });
  const cam = renderCamera(r);
  for (const v of vols) {
    if (v.id !== targetId) {
      const m = new THREE.Mesh(shapeGeometry(v), clay); m.applyMatrix4(volumeMatrix(v)); sc.add(m);
      const l = new THREE.LineSegments(shapeEdges(v), line); l.applyMatrix4(volumeMatrix(v)); sc.add(l); continue;
    }
    if ((v.shape ?? "box") !== "box") { shapeDollhouse(sc, levelled(v), cam, clay, line); continue; }
    const g = new THREE.Group(); g.position.set(v.x, v.y0, v.z); g.rotation.y = THREE.MathUtils.degToRad(v.rot); sc.add(g);
    const h = heightOf(v), hw = v.w / 2, hd = v.d / 2;
    const inner = new THREE.MeshLambertMaterial({ color: 0xd2d2d2, side: THREE.DoubleSide });
    const walls: [number, number, number, number, THREE.Vector3][] = [
      [v.w, 0, -hd, 0, new THREE.Vector3(0, 0, -1)], [v.w, 0, hd, Math.PI, new THREE.Vector3(0, 0, 1)],
      [v.d, hw, 0, -Math.PI / 2, new THREE.Vector3(1, 0, 0)], [v.d, -hw, 0, Math.PI / 2, new THREE.Vector3(-1, 0, 0)]];
    g.updateMatrixWorld();
    for (const [w, x, z, ry, n] of walls) {
      const wp = new THREE.Vector3(x, h / 2, z).applyMatrix4(g.matrixWorld);
      const nw = n.clone().applyQuaternion(g.quaternion);
      if (nw.dot(cam.position.clone().sub(wp)) > 0) continue; // faces the camera → cut away
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), inner); m.position.set(x, h / 2, z); m.rotation.y = ry; g.add(m);
    }
    for (let k = 0; k <= v.floors; k++) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(v.w, 0.3, v.d), clay); slab.position.y = Math.min(h - 0.15, k * v.floorH + 0.15); g.add(slab);
      const l = new THREE.LineSegments(new THREE.EdgesGeometry(slab.geometry), line); l.position.copy(slab.position); g.add(l);
    }
  }
  G.localClippingEnabled = true;
  G.render(sc, cam);
  return G.domElement.toDataURL("image/png");
}

/** Dollhouse guide for curved / special shapes: cut vertically through the centre, the half facing the camera removed,
 *  inside surfaces shown lighter; round towers and courtyard blocks also get a slab at every floor. */
function shapeDollhouse(sc: THREE.Scene, v: Volume, cam: THREE.Camera, clay: THREE.Material, line: THREE.LineBasicMaterial) {
  const c = new THREE.Vector3(v.x, v.y0, v.z), toCam = cam.position.clone().sub(c); toCam.y = 0; toCam.normalize();
  const n = toCam.clone().negate(), plane = new THREE.Plane(n, -n.dot(c)); // keeps the far half
  const M = volumeMatrix(v);
  const outer = new THREE.MeshLambertMaterial({ color: 0xbdbdbd, side: THREE.FrontSide, clippingPlanes: [plane] });
  const inner = new THREE.MeshLambertMaterial({ color: 0xe2e2e0, side: THREE.BackSide, clippingPlanes: [plane] });
  for (const mat of [outer, inner]) { const m = new THREE.Mesh(shapeGeometry(v), mat); m.applyMatrix4(M); sc.add(m); }
  const l = new THREE.LineSegments(shapeEdges(v), new THREE.LineBasicMaterial({ color: 0x464646, clippingPlanes: [plane] })); l.applyMatrix4(M); sc.add(l);
  if (cutKind(v) === "floors") for (let k = 0; k < v.floors; k++) {
    const slab = new THREE.Mesh(shapeGeometry(v), new THREE.MeshLambertMaterial({ color: 0xc8c8c6, side: THREE.DoubleSide, clippingPlanes: [plane] }));
    slab.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(v.x, v.y0 + k * v.floorH + 0.15, v.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, THREE.MathUtils.degToRad(v.rot), 0)), new THREE.Vector3(v.w * 0.99, 0.3, v.d * 0.99)));
    sc.add(slab);
  } else { // the floor of the hall under a dome / vault / roof
    const fl = new THREE.Mesh(new THREE.CircleGeometry(0.5, 64), new THREE.MeshLambertMaterial({ color: 0xc8c8c6, side: THREE.DoubleSide, clippingPlanes: [plane] }));
    fl.rotation.x = -Math.PI / 2; fl.scale.set(v.w * 0.98, v.d * 0.98, 1); fl.position.set(v.x, v.y0 + 0.05, v.z); fl.rotation.z = -THREE.MathUtils.degToRad(v.rot); sc.add(fl);
  }
  void clay; void line;
}

/* ---------- image helpers ---------- */
export async function baseSize(url: string) {
  const im = await loadImage(url); const W = Math.min(2048, im.naturalWidth); return { im, W, H: Math.round(W * im.naturalHeight / im.naturalWidth) };
}
/** Mask → white-alpha canvas at W×H, optionally grown (px at mask res) and feathered (px at output res). */
export function maskCanvas(m: Uint8Array, mw: number, mh: number, W: number, H: number, grow = 0, feather = 0) {
  const g = grow ? morph(m, mw, mh, grow, true) : m;
  const c = document.createElement("canvas"); c.width = mw; c.height = mh; const x = c.getContext("2d")!; const d = x.createImageData(mw, mh);
  for (let i = 0; i < g.length; i++) if (g[i]) d.data.set([255, 255, 255, 255], i * 4);
  x.putImageData(d, 0, 0);
  const o = document.createElement("canvas"); o.width = W; o.height = H; const ox = o.getContext("2d")!;
  if (feather) ox.filter = `blur(${feather}px)`; ox.drawImage(c, 0, 0, W, H); return o;
}
/** Draw `src` over `ctx` only through `mask` (white-alpha canvas). */
export function drawThrough(ctx: CanvasRenderingContext2D, src: CanvasImageSource, mask: HTMLCanvasElement) {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const t = document.createElement("canvas"); t.width = W; t.height = H; const x = t.getContext("2d")!;
  x.drawImage(mask, 0, 0); x.globalCompositeOperation = "source-in"; x.drawImage(src, 0, 0, W, H); ctx.drawImage(t, 0, 0);
}
export function tintThrough(ctx: CanvasRenderingContext2D, mask: HTMLCanvasElement, color: string, alpha: number) {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const t = document.createElement("canvas"); t.width = W; t.height = H; const x = t.getContext("2d")!;
  x.drawImage(mask, 0, 0); x.globalCompositeOperation = "source-in"; x.fillStyle = color; x.fillRect(0, 0, W, H);
  ctx.save(); ctx.globalAlpha = alpha; ctx.drawImage(t, 0, 0); ctx.restore();
}
export const toJpeg = (c: HTMLCanvasElement) => c.toDataURL("image/jpeg", 0.93);
export const newCanvas = (W: number, H: number) => { const c = document.createElement("canvas"); c.width = W; c.height = H; return c; };
