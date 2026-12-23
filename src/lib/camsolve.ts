/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Single-photo camera calibration for street / building photos ("Manhattan world"):
// 1) detect straight line segments, 2) find three orthogonal vanishing directions with RANSAC while
// searching the focal length, 3) turn them into lens + pitch + roll + a yaw aligned to the buildings.
// Pure maths on a grayscale buffer, so it runs in the browser.

export interface Segment { x1: number; y1: number; x2: number; y2: number; len: number }
export interface Solve {
  ok: boolean; reason?: string;
  W: number; H: number;
  f: number;                 // focal length in pixels (image height H)
  fovV: number;              // vertical field of view, degrees
  pitch: number; roll: number; // degrees (pitch > 0 = looking up)
  forward: [number, number, number]; // camera forward in world coords (Y up, X along one building direction)
  up: [number, number, number];      // world up in camera coords (x right, y down, z forward)
  X: [number, number, number]; Z: [number, number, number]; // world X / Z in camera coords
  dirs: [number, number, number][];  // the three vanishing directions in camera coords
  axisOf: number[];          // per segment: 0/1/2 axis it supports, -1 = outlier
  segments: Segment[];
  horizon: [number, number, number, number] | null; // x1,y1,x2,y2 in image px (may be off-image)
  support: number;           // share of line length explained
}

/* ---------------- line segments (simplified LSD: gradient-angle region growing + PCA fit) ---------------- */
export function detectSegments(gray: Float32Array, W: number, H: number, minLen = Math.max(W, H) * 0.035): Segment[] {
  // light blur
  const b = new Float32Array(W * H);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    let s = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) s += gray[(y + j) * W + x + i] * (i === 0 && j === 0 ? 4 : i === 0 || j === 0 ? 2 : 1);
    b[y * W + x] = s / 16;
  }
  const mag = new Float32Array(W * H), ang = new Float32Array(W * H);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x;
    const gx = (b[i - W + 1] + 2 * b[i + 1] + b[i + W + 1]) - (b[i - W - 1] + 2 * b[i - 1] + b[i + W - 1]);
    const gy = (b[i + W - 1] + 2 * b[i + W] + b[i + W + 1]) - (b[i - W - 1] + 2 * b[i - W] + b[i - W + 1]);
    mag[i] = Math.hypot(gx, gy) / 4; ang[i] = Math.atan2(gx, -gy); // level-line angle
  }
  const T = 5.2; // gradient threshold (0..255 scale)
  const order: number[] = [];
  for (let i = 0; i < W * H; i++) if (mag[i] > T) order.push(i);
  order.sort((p, q) => mag[q] - mag[p]);
  const used = new Uint8Array(W * H), tol = (22.5 * Math.PI) / 180;
  const segs: Segment[] = [];
  const stack: number[] = [], reg: number[] = [];
  for (const seed of order) {
    if (used[seed]) continue;
    reg.length = 0; stack.length = 0; stack.push(seed); used[seed] = 1;
    let sx = Math.cos(ang[seed]), sy = Math.sin(ang[seed]), th = ang[seed];
    while (stack.length) {
      const p = stack.pop()!; reg.push(p);
      const px = p % W, py = (p / W) | 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const x = px + i, y = py + j; if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue;
        const q = y * W + x; if (used[q] || mag[q] <= T) continue;
        let d = Math.abs(ang[q] - th); if (d > Math.PI) d = 2 * Math.PI - d;
        if (d > tol) continue;
        used[q] = 1; stack.push(q); sx += Math.cos(ang[q]); sy += Math.sin(ang[q]); th = Math.atan2(sy, sx);
      }
    }
    if (reg.length < minLen * 0.8) continue;
    // weighted PCA
    let wsum = 0, mx = 0, my = 0;
    for (const p of reg) { const w = mag[p]; wsum += w; mx += w * (p % W); my += w * ((p / W) | 0); }
    mx /= wsum; my /= wsum;
    let cxx = 0, cyy = 0, cxy = 0;
    for (const p of reg) { const w = mag[p], dx = (p % W) - mx, dy = ((p / W) | 0) - my; cxx += w * dx * dx; cyy += w * dy * dy; cxy += w * dx * dy; }
    const tr = cxx + cyy, det = cxx * cyy - cxy * cxy, l1 = tr / 2 + Math.sqrt(Math.max(0, tr * tr / 4 - det)), l2 = tr - l1;
    if (l2 / l1 > 0.012) continue; // not thin enough
    let vx = cxy, vy = l1 - cxx; if (Math.abs(vx) + Math.abs(vy) < 1e-9) { vx = 1; vy = 0; }
    const n = Math.hypot(vx, vy); vx /= n; vy /= n;
    let tmin = Infinity, tmax = -Infinity;
    for (const p of reg) { const t = ((p % W) - mx) * vx + (((p / W) | 0) - my) * vy; if (t < tmin) tmin = t; if (t > tmax) tmax = t; }
    const len = tmax - tmin; if (len < minLen) continue;
    segs.push({ x1: mx + vx * tmin, y1: my + vy * tmin, x2: mx + vx * tmax, y2: my + vy * tmax, len });
  }
  return segs;
}

/* ---------------- Manhattan vanishing directions ---------------- */
type V3 = [number, number, number];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

function rng(seed: number) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function normals(segs: Segment[], f: number, cx: number, cy: number) {
  return segs.map((s) => norm(cross([(s.x1 - cx) / f, (s.y1 - cy) / f, 1], [(s.x2 - cx) / f, (s.y2 - cy) / f, 1])));
}

function score(ns: V3[], lens: number[], d: V3[], thr: number) {
  let sc = 0;
  for (let k = 0; k < ns.length; k++) {
    const n = ns[k]; let best = thr;
    for (let i = 0; i < 3; i++) { const e = Math.abs(dot(n, d[i])); if (e < best) best = e; }
    if (best < thr) sc += lens[k] * (1 - best / thr);
  }
  return sc;
}

function ransac(ns: V3[], lens: number[], iters: number, thr: number, r: () => number) {
  const total = lens.reduce((a, b) => a + b, 0);
  const pick = () => { let t = r() * total; for (let i = 0; i < lens.length; i++) { t -= lens[i]; if (t <= 0) return i; } return lens.length - 1; };
  let best = -1, bestD: V3[] | null = null;
  for (let it = 0; it < iters; it++) {
    const a = pick(), b = pick(), c = pick(); if (a === b || a === c || b === c) continue;
    const d1 = norm(cross(ns[a], ns[b])); if (!isFinite(d1[0]) || Math.abs(dot(d1, ns[c])) > 0.999) continue;
    const d2 = norm(cross(ns[c], d1)); const d3 = norm(cross(d1, d2));
    const sc = score(ns, lens, [d1, d2, d3], thr);
    if (sc > best) { best = sc; bestD = [d1, d2, d3]; }
  }
  return { best, d: bestD };
}

/** Vertical fov of a 26 mm-equivalent lens (typical phone main camera) for this image's orientation. */
function priorFov(W: number, H: number) {
  const diag = (2 * Math.atan(21.6 / 26)) ; // half-diagonal of 36x24 = 21.6 mm
  const d = Math.hypot(W, H); return (2 * Math.atan(Math.tan(diag / 2) * (H / d)) * 180) / Math.PI;
}

export function solveCamera(segs: Segment[], W: number, H: number): Solve {
  const fail = (reason: string): Solve => ({ ok: false, reason, W, H, f: 0, fovV: 0, pitch: 0, roll: 0, forward: [0, 0, -1], up: [0, -1, 0], X: [1, 0, 0], Z: [0, 0, -1], dirs: [], axisOf: [], segments: segs, horizon: null, support: 0 });
  if (segs.length < 8) return fail("Not enough straight lines in the photo.");
  const cx = W / 2, cy = H / 2, lens = segs.map((s) => s.len), total = lens.reduce((a, b) => a + b, 0);
  const thr = Math.sin((1.6 * Math.PI) / 180);
  const r = rng(7);
  const fOf = (fov: number) => H / 2 / Math.tan((fov * Math.PI) / 360);
  // coarse search over the vertical field of view, then refine
  let best = { sc: -1, f: 0, d: null as V3[] | null };
  const curve: { fov: number; sc: number }[] = [];
  for (let fov = 15; fov <= 120; fov += 3) {
    const f = fOf(fov), ns = normals(segs, f, cx, cy);
    const { best: sc, d } = ransac(ns, lens, 700, thr, r);
    curve.push({ fov, sc });
    if (sc > best.sc) best = { sc, f, d };
  }
  // When the photo doesn't pin the lens down (e.g. a facade seen straight on), many lenses fit almost equally well.
  // Then prefer the one closest to a typical phone / 35 mm-equivalent lens.
  if ((globalThis as any).__debugCurve) (globalThis as any).__debugCurve(curve);
  // A real lens shows up as an interior peak. A curve that just keeps rising towards the edge of the search
  // (typical for a facade seen straight on) means the photo doesn't constrain the lens: use a phone-like prior.
  const bi = curve.reduce((a, c, i) => (c.sc > curve[a].sc ? i : a), 0);
  const sorted = curve.map((c) => c.sc).sort((a, b) => a - b), median = sorted[sorted.length >> 1];
  const weak = bi <= 1 || bi >= curve.length - 2 || curve[bi].sc < median * 1.08;
  const prior = priorFov(W, H);
  let fovC = weak ? prior : (2 * Math.atan(H / 2 / best.f) * 180) / Math.PI;
  if (weak) best = { sc: -1, f: fOf(fovC), d: null };
  for (let fov = Math.max(10, fovC - (weak ? 1.5 : 5)); fov <= fovC + (weak ? 1.5 : 5); fov += 0.5) {
    const f = fOf(fov), ns = normals(segs, f, cx, cy);
    const { best: sc, d } = ransac(ns, lens, 900, thr, r);
    if (sc > best.sc) best = { sc, f, d };
  }
  if (!best.d) return fail("Could not find vanishing directions.");
  const f = best.f, ns = normals(segs, f, cx, cy), d = best.d;
  const axisOf = ns.map((n) => { let bi = -1, be = thr; for (let i = 0; i < 3; i++) { const e = Math.abs(dot(n, d[i])); if (e < be) { be = e; bi = i; } } return bi; });
  const support = axisOf.reduce((a, ax, k) => a + (ax >= 0 ? lens[k] : 0), 0) / total;
  // vertical = direction closest to the image's y axis
  const vi = [0, 1, 2].sort((a, b) => Math.abs(d[b][1]) - Math.abs(d[a][1]))[0];
  let up = d[vi]; if (up[1] > 0) up = [-up[0], -up[1], -up[2]];          // up points to -y (image up)
  const hz = [0, 1, 2].filter((i) => i !== vi);
  // world X = the horizontal direction with more line support (ties: closer to the camera's right)
  const supp = hz.map((i) => axisOf.reduce((a, ax, k) => a + (ax === i ? lens[k] : 0), 0));
  let X = d[supp[0] >= supp[1] ? hz[0] : hz[1]]; if (X[0] < 0) X = [-X[0], -X[1], -X[2]];
  X = norm(cross(up, cross(X, up)));                                     // exactly horizontal
  const Z = norm(cross(X, up));                                          // right-handed: X, Y=up, Z
  // camera axes (cam coords: x right, y down, z forward) expressed in world coords
  const toW = (v: V3): V3 => [dot(v, X), dot(v, up), dot(v, Z)];
  const fwdW = toW([0, 0, 1]), rightW = toW([1, 0, 0]);
  const pitch = (Math.asin(Math.max(-1, Math.min(1, fwdW[1]))) * 180) / Math.PI;
  const roll = (Math.asin(Math.max(-1, Math.min(1, rightW[1]))) * 180) / Math.PI;
  // horizon: image points p with up · K^-1 p = 0  ->  a x + b y + c = 0
  const a = up[0] / f, bb = up[1] / f, c = up[2] - (up[0] * cx + up[1] * cy) / f;
  let horizon: Solve["horizon"] = null;
  if (Math.abs(bb) > 1e-9) horizon = [0, -c / bb, W, -(a * W + c) / bb];
  return { ok: support > 0.25, reason: support <= 0.25 ? "Few lines agree; check the result." : weak ? "Lens is a guess (the photo has one main direction): adjust Lens if the grid looks too wide or narrow." : undefined, W, H, f, fovV: (2 * Math.atan(H / 2 / f) * 180) / Math.PI,
    pitch, roll, forward: fwdW, up, X, Z, dirs: d, axisOf, segments: segs, horizon, support };
}
