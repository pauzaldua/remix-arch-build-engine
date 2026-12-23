/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Pro: running and recent Nano Banana calls, with cancel; failed cutaway / motion / works steps can be retried.
import { useEffect, useState } from "react";
import { Loader2, X, RotateCcw, ListChecks } from "lucide-react";
import { useJobs, type Job } from "../lib/jobs";
import { useStore } from "../store";
import { buildLift, buildDollhouse, buildConstruction, buildSite, volumesOf } from "./CutawayTab";
import { prepareMotion } from "./MotionTab";
import { buildRenoTimeline } from "./RenovateTab";
import { levelled } from "../lib/shapes";

/** Re-run the step a failed call belonged to (those builders only make what's still missing). */
export function retryFor(j: Job): (() => void) | null {
  const r = useStore.getState().renders.find((x) => x.id === j.renderId); if (!r || !j.tag) return null;
  const t = j.tag;
  if (t.startsWith("site_")) return () => buildSite(r);
  if (t.startsWith("motion_")) return () => prepareMotion(r, "render");
  if (t.startsWith("reno_")) return () => buildRenoTimeline(r);
  const m = t.match(/^(.+?)_(plate|f\d+|doll|build_\w+)$/); if (!m) return null;
  const v = volumesOf(r).find((x) => x.id === m[1]); if (!v) return null;
  const lv = levelled(v);
  if (m[2] === "doll") return () => buildDollhouse(r, lv);
  if (m[2].startsWith("build_")) return () => buildConstruction(r, lv);
  return () => buildLift(r, lv);
}

export function useTick(on: boolean, ms = 500) { const [, set] = useState(0); useEffect(() => { if (!on) return; const t = setInterval(() => set((n) => n + 1), ms); return () => clearInterval(t); }, [on, ms]); }
export const fmt = (s: number) => (s < 60 ? `${Math.round(s)} s` : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`);

export function JobsChip() {
  const { jobs, cancel, dismiss, clear } = useJobs(); const [open, setOpen] = useState(false);
  const run = jobs.filter((j) => j.status === "run"), bad = jobs.filter((j) => j.status === "err");
  useTick(open || run.length > 0);
  if (!jobs.length) return null;
  return (
    <div className="jobs-wrap">
      <button className={`chip jobs-chip ${bad.length ? "bad" : ""}`} onClick={() => setOpen(!open)}>
        {run.length ? <Loader2 size={14} className="spin" /> : <ListChecks size={14} />} {run.length ? `${run.length} running` : bad.length ? `${bad.length} failed` : "Jobs"}
      </button>
      {open && (
        <div className="jobs-panel card">
          <div className="jobs-h"><b>Nano Banana 3 calls</b><button className="mini" onClick={clear}>Clear finished</button><button className="iconbtn" onClick={() => setOpen(false)}><X size={15} /></button></div>
          {jobs.map((j) => {
            const el = ((j.status === "run" ? Date.now() : j.t0 + (j.ms ?? 0)) - j.t0) / 1000; const p = Math.min(0.97, el / j.est);
            const retry = j.status === "err" ? retryFor(j) : null;
            return (
              <div key={j.id} className={`job ${j.status}`}>
                <div className="job-l"><span>{j.label}{j.tag ? <em> · {j.tag}</em> : null}</span>
                  <span className="mono">{j.status === "run" ? `${fmt(el)} / ~${fmt(j.est)}` : j.status === "done" ? fmt(el) : j.status === "cancel" ? "cancelled" : "failed"}</span></div>
                {j.status === "run" && <div className="job-bar"><i style={{ width: `${p * 100}%` }} /></div>}
                {j.status === "err" && <div className="job-err">{j.error}</div>}
                <div className="job-a">
                  {j.status === "run" && <button className="mini" onClick={() => cancel(j.id)}>Cancel</button>}
                  {retry && <button className="mini dark" onClick={() => { dismiss(j.id); retry(); }}><RotateCcw size={12} /> Retry</button>}
                  {j.status === "err" && !retry && <span className="job-hint">Run it again from its tab</span>}
                  {j.status !== "run" && <button className="mini" onClick={() => dismiss(j.id)}>Dismiss</button>}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** The wait screen: what Nano Banana 3 is doing, how long it has taken, about how long it takes, and cancel. */
export function JobProgress({ project }: { project: string }) {
  const { jobs, cancel } = useJobs();
  const run = jobs.filter((j) => j.status === "run" && j.project === project);
  useTick(run.length > 0);
  if (!run.length) return null;
  const now = Date.now(), first = [...run].sort((a, b) => a.t0 - b.t0)[0];
  const el = (now - first.t0) / 1000, est = Math.max(...run.map((j) => (j.t0 - first.t0) / 1000 + j.est));
  const p = Math.min(0.97, el / est), over = el > est * 1.15;
  const kinds = [...new Set(run.map((j) => j.label))];
  return (
    <div className="lab-progress">
      <div className="lp-top"><Loader2 size={16} className="spin" /><b>{kinds.slice(0, 2).join(" + ")}{kinds.length > 2 ? ` + ${kinds.length - 2} more` : ""}</b>{run.length > 1 && <span className="mono">{run.length} calls in parallel</span>}</div>
      <div className="lp-bar"><i style={{ width: `${p * 100}%` }} /></div>
      <div className="lp-bot"><span className="mono">{fmt(el)} · {over ? "taking longer than usual" : `about ${fmt(Math.max(0, est - el))} left`}</span><span>{project === "lab" ? "You can switch modes, it keeps going." : "You can keep working, it keeps going."}</span><button className="mini" onClick={() => run.forEach((j) => cancel(j.id))}>Cancel</button></div>
    </div>
  );
}

