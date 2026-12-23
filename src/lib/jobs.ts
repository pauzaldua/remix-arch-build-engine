/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Every Nano Banana 3 call goes through jobFetch: a label, an estimate (learned from past calls), elapsed time and cancel.
// Uses an explicit wrapper instead of reassigning window.fetch (which is read-only in sandboxed iframes).
import { create } from "zustand";

export interface Job {
  id: string; kind: string; label: string; t0: number; est: number;
  status: "run" | "done" | "err" | "cancel"; error?: string; ms?: number;
  tag?: string; renderId?: string; project?: string;
}
interface JobsState { jobs: Job[]; cancel: (id: string) => void; dismiss: (id: string) => void; clear: () => void }
const ctl = new Map<string, AbortController>();
export const useJobs = create<JobsState>((set) => ({
  jobs: [],
  cancel: (id) => { ctl.get(id)?.abort(); },
  dismiss: (id) => set((s) => ({ jobs: s.jobs.filter((j) => j.id !== id) })),
  clear: () => set((s) => ({ jobs: s.jobs.filter((j) => j.status === "run") })),
}));

const MODEL_CALLS = /^\/api\/(render|relight|analyze|layer|parts|material|renovate|edit)$/;
const BASE_EST: Record<string, number> = { render: 60, relight: 35, analyze: 55, layer: 60, parts: 60, material: 60, renovate: 80,
  plate: 80, floor: 60, plot: 90, frame: 60, dig: 60, facade: 45, dollhouse: 70, depth: 50, behind: 55, renoStrip: 35, renoWorks: 40, edit: 55 };
const LABEL: Record<string, string> = { render: "Rendering", relight: "Relighting", analyze: "Reading IDs + depth", layer: "Making a layer", parts: "Finding the parts",
  material: "Swapping a material", renovate: "Renovating", plate: "Background plate", floor: "Cutting a floor", plot: "Empty plot", frame: "Building the frame",
  dig: "Foundations", facade: "Scaffolding", dollhouse: "Dollhouse", depth: "Reading depth", behind: "Rebuilding the background", renoStrip: "Works starting", renoWorks: "Works halfway", edit: "Editing" };
const kindOf = (ep: string, op?: string) => {
  if (ep !== "edit" || !op) return ep;
  if (op.startsWith("plate")) return "plate"; if (op.startsWith("floor")) return "floor"; if (op.startsWith("frame")) return "frame";
  if (op.startsWith("doll")) return "dollhouse"; if (op.startsWith("renoStrip")) return "renoStrip";
  return BASE_EST[op] ? op : "edit";
};
/** Learned average duration per kind (seconds) and per image model, kept in the browser. */
const DEFAULT_MODEL = "gemini-nano-banana-3";
let model = DEFAULT_MODEL;
const syncModel = () => fetch("/api/status").then((r) => r.json()).then((j) => { if (j?.model) model = j.model; }).catch(() => {});
syncModel(); window.addEventListener("abe-status", syncModel);
const learned = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem("abe_job_ms") || "{}"); } catch { return {}; } };
const mk = (kind: string) => (model === DEFAULT_MODEL ? kind : `${model}:${kind}`); // Nano Banana 3 keeps the plain keys learned so far
const learn = (kind: string, s: number) => { try { const l = learned(), k = mk(kind); l[k] = l[k] ? l[k] * 0.7 + s * 0.3 : s; localStorage.setItem("abe_job_ms", JSON.stringify(l)); } catch { /* private mode */ } };
export const estimateOf = (kind: string) => Math.round(learned()[mk(kind)] ?? BASE_EST[kind] ?? 60);

const GSTATIC_ASSET_PREFIX = "https://www.gstatic.com/aistudio/starter-apps/architectural_build_engine_ec4b86f5e5/";
const inlineCache = new Map<string, Promise<string>>();

async function inlineGstaticImage(val: unknown): Promise<unknown> {
  if (typeof val !== "string" || !val.startsWith(GSTATIC_ASSET_PREFIX)) return val;
  if (!inlineCache.has(val)) {
    inlineCache.set(val, (async () => {
      const resp = await globalThis.fetch(val);
      if (!resp.ok) throw new Error(`Failed to load starter asset (${resp.status})`);
      const blob = await resp.blob();
      return await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("Failed to read starter asset"));
        reader.readAsDataURL(blob);
      });
    })());
  }
  return inlineCache.get(val)!;
}

export async function jobFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = typeof input === "string" ? input : input instanceof URL ? input.pathname : input.url;
  const path = url.split("?")[0];
  if (!(init?.method === "POST" && MODEL_CALLS.test(path))) return globalThis.fetch(input, init);
  const ep = path.split("/").pop()!;
  let body: any = {}; try { body = JSON.parse(String(init.body)); } catch { /* not JSON */ }
  const kind = kindOf(ep, body.op);
  const id = Math.random().toString(36).slice(2, 10);
  const ac = new AbortController(); ctl.set(id, ac);
  const job: Job = { id, kind, label: LABEL[kind] ?? kind, t0: Date.now(), est: estimateOf(kind), status: "run", tag: body.tag, renderId: body.renderId, project: body.projectId };
  useJobs.setState((s) => ({ jobs: [job, ...s.jobs].slice(0, 40) }));
  const upd = (p: Partial<Job>) => useJobs.setState((s) => ({ jobs: s.jobs.map((j) => (j.id === id ? { ...j, ...p } : j)) }));
  try {
    let reqInit: RequestInit = { ...init, signal: ac.signal };
    if (typeof init.body === "string" && init.body.includes(GSTATIC_ASSET_PREFIX)) {
      const nextBody = { ...body };
      for (const field of ["image", "site", "gray", "idmap"]) {
        if (typeof nextBody[field] === "string" && nextBody[field].startsWith(GSTATIC_ASSET_PREFIX)) {
          nextBody[field] = await inlineGstaticImage(nextBody[field]);
        }
      }
      if (Array.isArray(nextBody.images)) {
        nextBody.images = await Promise.all(nextBody.images.map((item: unknown) => inlineGstaticImage(item)));
      }
      reqInit = { ...reqInit, body: JSON.stringify(nextBody) };
    }
    const res = await globalThis.fetch(input, reqInit);
    const ms = Date.now() - job.t0;
    if (res.ok) { upd({ status: "done", ms }); learn(kind, ms / 1000); }
    else { const t = await res.clone().json().catch(() => ({})); upd({ status: "err", ms, error: t.error || `HTTP ${res.status}` }); }
    return res;
  } catch (e: any) {
    const cancelled = ac.signal.aborted;
    upd({ status: cancelled ? "cancel" : "err", ms: Date.now() - job.t0, error: cancelled ? "Cancelled" : String(e.message || e) });
    throw cancelled ? new Error("Cancelled") : e;
  } finally { ctl.delete(id); }
}
