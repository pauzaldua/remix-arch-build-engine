/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { create } from "zustand";
import type { Aspect } from "../shared/presets";
import { SHAPES } from "./lib/shapes";
import { readLocalProject, writeLocalProject } from "./lib/localStore";

export type Shape = "box" | "cylinder" | "courtyard" | "dome" | "vault" | "arch" | "colonnade" | "gable" | "wedge" | "pyramid" | "cone";
export interface Volume {
  id: string; name: string;
  shape?: Shape;                  // default "box"
  count?: number;                 // colonnade: number of columns
  x: number; z: number;          // centre on the ground (m)
  w: number; d: number;          // footprint (m)
  floors: number; floorH: number; // height = floors * floorH
  y0: number;                     // base elevation (m), for stacked / cantilevered volumes
  rot: number;                    // yaw in degrees
  idIndex: number;                // colour in the ID pass
}
export interface CameraPose { pos: [number, number, number]; target: [number, number, number]; fov: number }
export interface Render {
  id: string; url: string; created: number; camera: CameraPose; aspect: Aspect;
  styleId: string; settingId: string; lightId: string; extra: string; ms: number;
  weatherId?: string; seasonId?: string; parentId?: string; site?: string; matchPhoto?: boolean; // relit variants keep the parent's camera + massing
  capFov: number;                 // vertical fov of the capture camera (gate), to realign on any window size
  analysis?: { seg: string; depth: string };
  layers?: Layer[];
  volumes?: Volume[];             // massing at render time (cutaways need the exact geometry)
  cuts?: Record<string, VolumeCut>;
  photo?: boolean;                // an imported photo (no massing)
  parts?: string;                 // architectural element matte (Renovate tab)
  partsScene?: "building" | "interior" | "outdoor"; // which element scheme `parts` was made with
  scene?: "building" | "interior" | "outdoor";      // what the image shows (Renovate tab)
  edit?: string;                  // label of a material / renovation edit
  batch?: string;                 // variations made together share a batch id
  fav?: boolean; name?: string;   // roll: starred (also the Present list) and a custom caption
  renoTl?: { strip?: string; works?: string }; // renovation timeline stages (raw model images, composited when shown)
  motion?: { depth?: string; behind?: string; behindDepth?: string; plotDepth?: string; plates?: Record<string, string>; depths?: Record<string, string> };
}
export interface VolumeCut { plate?: string; floors: Record<number, string>; dollhouse?: string; stages?: Record<string, string> }
export interface CutView { volumeId: string | null; mode: "lift" | "dollhouse" | "build"; level: number; stage: number; show: boolean }
export interface Layer {
  id: string; kind: "element" | "plate"; name: string;
  url: string; mask: string; hasAlpha: boolean; visible: boolean;
}
export type Tab = "Massing" | "Style" | "Scene" | "Layers" | "Cutaway" | "Motion" | "Renovate";
export type Move = "push" | "orbit" | "truck" | "crane" | "rise";
export interface MotionSet { source: "render" | "build"; move: Move; amount: number; depth: number; duration: number; playing: boolean; seq: string[] }
export interface Pick { ids: number[]; useDepth: boolean; depth: [number, number] }
export interface Site { url: string; name: string; w: number; h: number; opacity: number; show: boolean }
export interface SavedCamera { id: string; name: string; pose: CameraPose; aspect: Aspect; site?: Site | null }
export type Tool = "select" | "move" | "rotate" | "scale";

const uid = () => Math.random().toString(36).slice(2, 9);
export const heightOf = (v: Volume) => v.floors * v.floorH;

const DEFAULT_VOLUMES = (): Volume[] => [
  { id: uid(), name: "Mid-rise block", x: -6, z: -2, w: 14, d: 10, floors: 3, floorH: 3.2, y0: 0, rot: 0, idIndex: 0 },
  { id: uid(), name: "Tower", x: 9, z: -1, w: 12, d: 12, floors: 8, floorH: 3.2, y0: 0, rot: 0, idIndex: 1 },
  { id: uid(), name: "Arcade wing", x: 0, z: 10, w: 24, d: 4, floors: 1, floorH: 4.5, y0: 0, rot: 0, idIndex: 3 },
];

interface State {
  projectId: string; projectName: string;
  volumes: Volume[];
  selected: string | null;
  tool: Tool;
  styleId: string; settingId: string; lightId: string; extra: string; weatherId: string; seasonId: string;
  aspect: Aspect; imageSize: "1K" | "2K";
  match: import("./lib/automatch").MatchInfo | null; placing: boolean;
  site: Site | null; matchPhoto: boolean; gridOpacity: number; camLock: boolean; cameras: SavedCamera[]; lastPose: CameraPose | null;
  renders: Render[];
  viewing: string | null;          // render id shown over the viewport
  compare: number;                 // 0..1 wipe position
  ghost: number;                   // 0..1 opacity of the 3D boxes over the render
  generating: boolean; error: string | null;
  tab: Tab; pick: Pick; lift: number; cut: CutView; motion: MotionSet; reno: { parts: number[]; view: "image" | "parts"; target: number[]; picking: boolean }; variations: number; lab: string | null; safeFrame: boolean; rollFilter: "all" | "fav" | "renders" | "photos" | "edits"; handoff: { lab: string; id: string } | null; labPrompt: Record<string, string>; editExtra: string; relightExtra: string; renoExtra: string; layerWhat: string; placeFront: boolean; settingsOpen: boolean; matCustom: string; promptPick: Record<string, string>; dayT: number | null; dayCond: import("./lib/looks").Cond; labLast: Record<string, string>; labKey: number; labMade: Record<string, string[]>; renoStage: number | null; jobs: Record<string, "run" | "err">; layerView: "image" | "ids" | "depth"; busy: string | null; soloLayer: string | null;
  updateRender: (id: string, p: Partial<Render>) => void;
  past: Volume[][]; future: Volume[][];
  loaded: boolean;
  set: (p: Partial<State>) => void;
  commit: () => void;              // push current volumes to undo stack (call before an edit)
  update: (id: string, p: Partial<Volume>, record?: boolean) => void;
  add: (shape?: Shape) => void; duplicate: () => void; remove: () => void;
  undo: () => void; redo: () => void;
}

export const useStore = create<State>((set, get) => ({
  projectId: "default", projectName: "",
  volumes: DEFAULT_VOLUMES(), selected: null, tool: "move",
  styleId: "mediterranean", settingId: "plaza", lightId: "golden", extra: "", weatherId: "clear", seasonId: "summer",
  aspect: "1:1", imageSize: "2K",
  match: null, placing: false,
  site: null, matchPhoto: true, gridOpacity: 1, camLock: false, cameras: [], lastPose: null,
  renders: [], viewing: null, compare: 1, ghost: 0,
  generating: false, error: null,
  tab: "Style", lift: 0, cut: { volumeId: null, mode: "lift", level: 99, stage: 99, show: true }, motion: { source: "render", move: "push", amount: 1, depth: 3, duration: 6, playing: true, seq: [] }, reno: { parts: [], view: "image", target: [], picking: false }, variations: 1, lab: null, safeFrame: false, rollFilter: "all", handoff: null, labPrompt: {}, editExtra: "", relightExtra: "", renoExtra: "", layerWhat: "", placeFront: false, settingsOpen: false, matCustom: "", promptPick: {}, dayT: null, dayCond: {}, labLast: {}, labKey: 0, labMade: {}, renoStage: null, jobs: {}, pick: { ids: [], useDepth: false, depth: [0, 1] }, layerView: "image", busy: null, soloLayer: null,
  updateRender: (id, p) => set((s) => ({ renders: s.renders.map((r) => (r.id === id ? { ...r, ...p } : r)) })),
  past: [], future: [], loaded: false,
  set: (p) => set(p),
  commit: () => set((s) => ({ past: [...s.past.slice(-80), s.volumes.map((v) => ({ ...v }))], future: [] })),
  update: (id, p, record = false) => {
    if (record) get().commit();
    set((s) => ({ volumes: s.volumes.map((v) => (v.id === id ? { ...v, ...p } : v)) }));
  },
  add: (shape: Shape = "box") => {
    get().commit();
    const used = new Set(get().volumes.map((v) => v.idIndex));
    let idIndex = 0; while (used.has(idIndex) && idIndex < 9) idIndex++;
    const sp = SHAPES.find((x) => x.id === shape) ?? SHAPES[0];
    const v: Volume = { id: uid(), name: shape === "box" ? `Volume ${get().volumes.length + 1}` : `${sp.name} ${get().volumes.filter((x) => (x.shape ?? "box") === shape).length + 1}`,
      x: 0, z: 0, w: 10, d: 10, floors: 4, floorH: 3.2, y0: 0, rot: 0, idIndex, ...(shape !== "box" ? { shape } : {}), ...sp.preset };
    set((s) => ({ volumes: [...s.volumes, v], selected: v.id }));
  },
  duplicate: () => {
    const s = get(); const src = s.volumes.find((v) => v.id === s.selected); if (!src) return;
    s.commit();
    const used = new Set(s.volumes.map((v) => v.idIndex));
    let idIndex = 0; while (used.has(idIndex) && idIndex < 9) idIndex++;
    const v = { ...src, id: uid(), name: `${src.name} copy`, x: src.x + 3, z: src.z + 3, idIndex };
    set({ volumes: [...s.volumes, v], selected: v.id });
  },
  remove: () => {
    const s = get(); if (!s.selected) return;
    s.commit(); set({ volumes: s.volumes.filter((v) => v.id !== s.selected), selected: null });
  },
  undo: () => set((s) => (s.past.length ? { volumes: s.past[s.past.length - 1], past: s.past.slice(0, -1), future: [s.volumes, ...s.future] } : {})),
  redo: () => set((s) => (s.future.length ? { volumes: s.future[0], future: s.future.slice(1), past: [...s.past, s.volumes] } : {})),
}));

/* ---------- autosave (client-local IndexedDB + read-only bundled starter fallback) ---------- */
const SAVE_KEYS = ["labMade", "projectName", "variations", "volumes", "styleId", "settingId", "lightId", "weatherId", "seasonId", "extra", "aspect", "imageSize", "renders", "site", "matchPhoto", "gridOpacity", "camLock", "cameras", "lastPose"] as const;
export async function loadProject() {
  const s = useStore.getState();
  try {
    let p = await readLocalProject(s.projectId);
    if (!p) {
      const r = await fetch(`/api/project/${encodeURIComponent(s.projectId)}`);
      if (r.ok) p = await r.json();
    }
    if (p && typeof p === "object") {
      useStore.setState({ ...Object.fromEntries(SAVE_KEYS.filter((k) => k in p!).map((k) => [k, p![k]])) });
    }
  } catch { /* first run */ }
  useStore.setState({ loaded: true });
  let t: ReturnType<typeof setTimeout> | undefined;
  let last = "";
  useStore.subscribe((st) => {
    if (!st.loaded) return;
    const payload = Object.fromEntries(SAVE_KEYS.map((k) => [k, st[k]]));
    const data = JSON.stringify(payload);
    if (data === last) return;
    last = data;
    if (t) clearTimeout(t);
    t = setTimeout(() => { writeLocalProject(st.projectId, payload).catch(() => {}); }, 600);
  });
}
