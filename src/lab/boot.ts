/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Play start-up: its own project, then (when arriving from Pro) carry the render or the boxes over.
import { useStore, loadProject } from "../store";
import { bring } from "../switch";

useStore.setState({ projectId: "lab", lab: "home" });
export const boot = (async () => {
  await loadProject();
  const [path, qs] = location.hash.replace(/^#\/?/, "").split("?"); const q = new URLSearchParams(qs || "");
  if (q.get("from") !== "pro") return;
  const take = q.get("take") || "massing"; const mode = path || "reality";
  history.replaceState(null, "", `/lab/#/${mode}`);
  const got = await bring("pro", take); if (!got) return;
  if ("render" in got) useStore.setState({ handoff: { lab: mode, id: take } });
  else useStore.setState({ volumes: got.volumes, aspect: got.aspect ?? "1:1", styleId: got.styleId ?? "mediterranean", lastPose: got.lastPose, handoff: { lab: mode, id: "massing" } });
})();
