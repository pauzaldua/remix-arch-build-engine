/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Live handles on the viewport camera/controls, used by capture and by "view render" to restore a camera.
import * as THREE from "three";
import type { CameraPose } from "../store";

export const view: {
  camera: THREE.PerspectiveCamera | null;
  controls: { target: THREE.Vector3; update: () => void; enabled: boolean } | null;
  size: { w: number; h: number };
} = { camera: null, controls: null, size: { w: 1, h: 1 } };

export function getPose(): CameraPose | null {
  if (!view.camera || !view.controls) return null;
  const p = view.camera.position, t = view.controls.target;
  return { pos: [p.x, p.y, p.z], target: [t.x, t.y, t.z], fov: view.camera.fov };
}

export function setPose(p: CameraPose) {
  if (!view.camera || !view.controls) return;
  view.camera.position.set(...p.pos); view.controls.target.set(...p.target);
  view.camera.fov = p.fov; view.camera.updateProjectionMatrix(); view.controls.update();
}
