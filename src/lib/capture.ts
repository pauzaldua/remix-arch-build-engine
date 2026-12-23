/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Off-screen passes sent to Nano Banana 3: a gray-box view (grid floor) and a flat object-ID map,
// both from exactly the same camera, so the result keeps the camera and the geometry.
import * as THREE from "three";
import { ID_COLORS, aspectValue } from "../../shared/presets";
import { heightOf, type Volume, type CameraPose } from "../store";
import { shapeGeometry, shapeEdges } from "./shapes";

export const GATE_MARGIN = 0.9;

/** Largest rectangle of the render aspect that fits in the viewport (the "camera gate"). */
export function gateRect(vw: number, vh: number, aspect: string) {
  const a = aspectValue(aspect);
  let w = vw * GATE_MARGIN, h = w / a;
  if (h > vh * GATE_MARGIN) { h = vh * GATE_MARGIN; w = h * a; }
  return { x: (vw - w) / 2, y: (vh - h) / 2, w, h };
}

/** Camera that sees exactly the gate area of the viewport camera. */
export function gateCamera(pose: CameraPose, viewportH: number, gateH: number, aspect: string) {
  const fov = (2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(pose.fov) / 2) * (gateH / viewportH)) * 180) / Math.PI;
  const cam = new THREE.PerspectiveCamera(fov, aspectValue(aspect), 0.5, 3000);
  cam.position.set(...pose.pos); cam.lookAt(new THREE.Vector3(...pose.target)); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  return cam;
}

export function volumeMatrix(v: Volume) {
  const h = heightOf(v);
  return new THREE.Matrix4().compose(
    new THREE.Vector3(v.x, v.y0 + h / 2, v.z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, THREE.MathUtils.degToRad(v.rot), 0)),
    new THREE.Vector3(v.w, h, v.d),
  );
}

export function gridLines(size = 300, step = 3, major = 15, cMinor = 176, cMajor = 142) {
  const minor: number[] = [], maj: number[] = [];
  for (let a = -size / 2; a <= size / 2 + 1e-6; a += step) {
    const arr = Math.abs(a % major) < 1e-6 ? maj : minor;
    arr.push(a, 0.01, -size / 2, a, 0.01, size / 2, -size / 2, 0.01, a, size / 2, 0.01, a);
  }
  const mk = (pts: number[], c: number) => {
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: new THREE.Color().setRGB(c / 255, c / 255, c / 255, THREE.SRGBColorSpace) }));
  };
  const grp = new THREE.Group(); grp.add(mk(minor, cMinor), mk(maj, cMajor)); return grp;
}

let grayR: THREE.WebGLRenderer | null = null, idR: THREE.WebGLRenderer | null = null;

/** Site photo cropped like CSS object-fit: cover to W×H. */
export function coverCrop(img: HTMLImageElement, W: number, H: number) {
  const c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d")!;
  const s = Math.max(W / img.naturalWidth, H / img.naturalHeight), w = img.naturalWidth * s, h = img.naturalHeight * s;
  x.drawImage(img, (W - w) / 2, (H - h) / 2, w, h); return c;
}

export function capturePasses(volumes: Volume[], pose: CameraPose, viewportH: number, gateH: number, aspect: string, long = 1024, site?: HTMLImageElement | null) {
  const a = aspectValue(aspect);
  const W = Math.round(a >= 1 ? long : long * a), H = Math.round(a >= 1 ? long / a : long);
  grayR ??= new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true });
  grayR.setClearColor(0x000000, 0);
  idR ??= new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
  for (const r of [grayR, idR]) { r.setPixelRatio(1); r.setSize(W, H, false); r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.SRGBColorSpace; }
  const cam = gateCamera(pose, viewportH, gateH, aspect);

  // gray-box pass
  const g = new THREE.Scene();
  if (!site) { g.background = new THREE.Color().setRGB(236 / 255, 236 / 255, 233 / 255, THREE.SRGBColorSpace); g.add(gridLines()); }
  g.add(new THREE.HemisphereLight(0xffffff, 0x8a8a86, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(40, 80, 30); g.add(sun);
  const clay = new THREE.MeshLambertMaterial({ color: 0xbdbdbd, side: THREE.DoubleSide });
  const lineMat = new THREE.LineBasicMaterial({ color: 0x464646 });
  // ID pass
  const s = new THREE.Scene(); s.background = new THREE.Color(0, 0, 0);
  for (const v of volumes) {
    const m = volumeMatrix(v);
    const mesh = new THREE.Mesh(shapeGeometry(v), clay); mesh.applyMatrix4(m); g.add(mesh);
    const ln = new THREE.LineSegments(shapeEdges(v), lineMat); ln.applyMatrix4(m); g.add(ln);
    const [r, gg, b] = ID_COLORS[v.idIndex % ID_COLORS.length];
    const idm = new THREE.Mesh(shapeGeometry(v), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide,  color: new THREE.Color().setRGB(r / 255, gg / 255, b / 255, THREE.SRGBColorSpace) }));
    idm.applyMatrix4(m); s.add(idm);
  }
  grayR.render(g, cam);
  let gray: string, siteData: string | undefined;
  if (site) { // boxes composited over the cropped site photo
    const photo = coverCrop(site, W, H); siteData = photo.toDataURL("image/jpeg", 0.92);
    const comp = coverCrop(site, W, H); comp.getContext("2d")!.drawImage(grayR.domElement, 0, 0); gray = comp.toDataURL("image/png");
  } else gray = grayR.domElement.toDataURL("image/png");
  idR.render(s, cam); const idmap = idR.domElement.toDataURL("image/png");
  return { gray, idmap, site: siteData, width: W, height: H };
}
