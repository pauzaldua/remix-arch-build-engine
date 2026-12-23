/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Massing shapes. Every shape is built in a unit cube (-0.5..0.5 on each axis) and placed with volumeMatrix
// (scale = width × height × depth), so the gray pass, ID pass, cutaway masks and motion depth all share one geometry.
import * as THREE from "three";
import type { Volume, Shape } from "../store";

export type CutKind = "floors" | "shell" | "solid";
export const SHAPES: { id: Shape; name: string; floors: boolean; hint: string; prompt: (v: Volume) => string; preset: Partial<Volume> }[] = [
  { id: "box", name: "Block", floors: true, hint: "rectangular volume with floors", prompt: () => "a rectangular block", preset: {} },
  { id: "cylinder", name: "Cylinder", floors: true, hint: "round tower / rotunda", prompt: () => "a round cylindrical tower (curved facade)", preset: { w: 12, d: 12, floors: 6 } },
  { id: "courtyard", name: "Courtyard", floors: true, hint: "perimeter block around an open court", prompt: () => "a perimeter block around an open central courtyard", preset: { w: 30, d: 30, floors: 5 } },
  { id: "dome", name: "Dome", floors: false, hint: "hemispherical dome", prompt: () => "a hemispherical dome (curved roof surface, no floors visible)", preset: { w: 14, d: 14, floors: 3, floorH: 3 } },
  { id: "vault", name: "Barrel vault", floors: false, hint: "half-cylinder roof along the depth", prompt: () => "a barrel-vaulted roof (half-cylinder) running along its length", preset: { w: 12, d: 24, floors: 2, floorH: 3 } },
  { id: "arch", name: "Arch", floors: false, hint: "gate / bridge with a round opening", prompt: () => "a monumental arch: two piers with a semicircular opening through it", preset: { w: 12, d: 4, floors: 4, floorH: 3 } },
  { id: "colonnade", name: "Colonnade", floors: false, hint: "row of columns with a beam", prompt: (v) => `a colonnade: ${v.count ?? 8} free-standing round columns on a base with a continuous beam on top`, preset: { w: 24, d: 3, floors: 2, floorH: 3.5, count: 8 } },
  { id: "gable", name: "Gable roof", floors: false, hint: "pitched roof, ridge along the width", prompt: () => "a pitched gable roof (ridge along its length)", preset: { w: 12, d: 10, floors: 1, floorH: 3.5 } },
  { id: "wedge", name: "Wedge", floors: false, hint: "sloped volume / ramp / mono-pitch", prompt: () => "a sloped wedge volume rising from one side to the other", preset: { w: 12, d: 12, floors: 3 } },
  { id: "pyramid", name: "Pyramid", floors: false, hint: "square pyramid / hip roof", prompt: () => "a square pyramid", preset: { w: 12, d: 12, floors: 3 } },
  { id: "cone", name: "Spire / cone", floors: false, hint: "round spire or conical roof", prompt: () => "a conical spire", preset: { w: 6, d: 6, floors: 4 } },
];
/** How a shape is cut open: floors (plan cuts, slabs), shell (hollow: look inside) or solid (clean solid section). */
export const cutKind = (v: Volume): CutKind => {
  const s = v.shape ?? "box";
  return s === "box" || s === "cylinder" || s === "courtyard" ? "floors" : s === "dome" || s === "vault" || s === "gable" ? "shell" : "solid";
};
/** For cutaways: shapes without floors are sliced into a few even levels (≈3 m), so floor-lift / construction work the same way. */
export const levelled = (v: Volume): Volume => {
  if (hasFloors(v)) return v;
  const h = v.floors * v.floorH, n = Math.max(2, Math.min(6, Math.round(h / 3)));
  return { ...v, floors: n, floorH: h / n };
};
export const shapeOf = (v: Volume) => SHAPES.find((s) => s.id === (v.shape ?? "box")) ?? SHAPES[0];
export const hasFloors = (v: Volume) => shapeOf(v).floors;

/** Extrude a 2D outline (in x/y, unit square) along z from -0.5 to 0.5. */
function extrudeXY(shape: THREE.Shape, curveSegs = 32) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false, curveSegments: curveSegs });
  g.translate(0, 0, -0.5); return g;
}
const merge = (gs: THREE.BufferGeometry[]) => {
  // minimal merge (positions + normals + index) to avoid pulling in BufferGeometryUtils
  const parts = gs.map((g) => g.index ? g.toNonIndexed() : g);
  const n = parts.reduce((a, g) => a + g.attributes.position.count, 0);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); let o = 0;
  for (const g of parts) { g.computeVertexNormals(); pos.set(g.attributes.position.array as Float32Array, o * 3); nor.set(g.attributes.normal.array as Float32Array, o * 3); o += g.attributes.position.count; }
  const m = new THREE.BufferGeometry(); m.setAttribute("position", new THREE.BufferAttribute(pos, 3)); m.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); return m;
};

const cache = new Map<string, THREE.BufferGeometry>();
/** Unit-space geometry for a volume. Columns depend on the real proportions so they stay round. */
export function shapeGeometry(v: Volume): THREE.BufferGeometry {
  const s = v.shape ?? "box";
  const key = s === "colonnade" ? `${s}|${v.count ?? 8}|${v.w.toFixed(2)}|${v.d.toFixed(2)}|${(v.floors * v.floorH).toFixed(2)}` : s;
  if (cache.has(key)) return cache.get(key)!;
  let g: THREE.BufferGeometry;
  switch (s) {
    case "cylinder": g = new THREE.CylinderGeometry(0.5, 0.5, 1, 64); break;
    case "cone": g = new THREE.ConeGeometry(0.5, 1, 64); break;
    case "pyramid": g = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1); g.rotateY(Math.PI / 4); break;
    case "dome": {
      const d = new THREE.SphereGeometry(0.5, 64, 24, 0, Math.PI * 2, 0, Math.PI / 2); d.scale(1, 2, 1); d.translate(0, -0.5, 0);
      const base = new THREE.CircleGeometry(0.5, 64); base.rotateX(Math.PI / 2); base.translate(0, -0.5, 0);
      g = merge([d, base]); break;
    }
    case "vault": {
      const sh = new THREE.Shape(); sh.moveTo(-0.5, -0.5); sh.absarc(0, -0.5, 0.5, Math.PI, 0, true); sh.lineTo(-0.5, -0.5);
      g = extrudeXY(sh, 48); g.scale(1, 2, 1); g.translate(0, 0.5, 0); break; // half-disc 0..1 tall → fit -0.5..0.5
    }
    case "arch": {
      const sh = new THREE.Shape(); sh.moveTo(-0.5, -0.5); sh.lineTo(0.5, -0.5); sh.lineTo(0.5, 0.5); sh.lineTo(-0.5, 0.5); sh.lineTo(-0.5, -0.5);
      const hole = new THREE.Path(); const r = 0.3, spring = 0.12; // opening 60% wide, springs at 62% of the height
      hole.moveTo(-r, -0.5); hole.lineTo(-r, spring); hole.absarc(0, spring, r, Math.PI, 0, true); hole.lineTo(r, -0.5); hole.lineTo(-r, -0.5);
      sh.holes.push(hole); g = extrudeXY(sh, 48); break;
    }
    case "courtyard": {
      const sh = new THREE.Shape(); sh.moveTo(-0.5, -0.5); sh.lineTo(0.5, -0.5); sh.lineTo(0.5, 0.5); sh.lineTo(-0.5, 0.5); sh.lineTo(-0.5, -0.5);
      const k = 0.3, hole = new THREE.Path(); hole.moveTo(-k, -k); hole.lineTo(-k, k); hole.lineTo(k, k); hole.lineTo(k, -k); hole.lineTo(-k, -k);
      sh.holes.push(hole); g = extrudeXY(sh); g.rotateX(-Math.PI / 2); break; // court open to the sky
    }
    case "gable": {
      const sh = new THREE.Shape(); sh.moveTo(-0.5, -0.5); sh.lineTo(0.5, -0.5); sh.lineTo(0, 0.5); sh.lineTo(-0.5, -0.5);
      g = extrudeXY(sh); g.rotateY(Math.PI / 2); break; // triangle across the depth, ridge along the width
    }
    case "wedge": {
      const sh = new THREE.Shape(); sh.moveTo(-0.5, -0.5); sh.lineTo(0.5, -0.5); sh.lineTo(-0.5, 0.5); sh.lineTo(-0.5, -0.5);
      g = extrudeXY(sh); break;
    }
    case "colonnade": {
      const n = Math.max(2, Math.round(v.count ?? 8)), h = v.floors * v.floorH;
      const base = 0.06, beam = 0.1; // fractions of the height
      const rW = Math.min(v.w / n * 0.28, v.d * 0.35); // column radius in metres, round in plan
      const parts: THREE.BufferGeometry[] = [];
      const plinth = new THREE.BoxGeometry(1, base, 1); plinth.translate(0, -0.5 + base / 2, 0); parts.push(plinth);
      const top = new THREE.BoxGeometry(1, beam, 1); top.translate(0, 0.5 - beam / 2, 0); parts.push(top);
      const ch = 1 - base - beam;
      for (let i = 0; i < n; i++) {
        const c = new THREE.CylinderGeometry(0.5, 0.5, ch, 32); c.scale((2 * rW) / v.w, 1, (2 * rW) / v.d);
        c.translate(-0.5 + (i + 0.5) / n, -0.5 + base + ch / 2, 0); parts.push(c);
      }
      g = merge(parts); void h; break;
    }
    default: g = new THREE.BoxGeometry(1, 1, 1);
  }
  g.computeBoundingBox(); g.computeBoundingSphere();
  cache.set(key, g); return g;
}

const edgeCache = new WeakMap<THREE.BufferGeometry, THREE.EdgesGeometry>();
export function shapeEdges(v: Volume) {
  const g = shapeGeometry(v); if (!edgeCache.has(g)) edgeCache.set(g, new THREE.EdgesGeometry(g, 28)); return edgeCache.get(g)!;
}
