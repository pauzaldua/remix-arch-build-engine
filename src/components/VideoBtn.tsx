/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from "react";
import { Film, Loader2 } from "lucide-react";
import { useStore } from "../store";
import { stepsVideo } from "../lib/stepsvideo";

/** Pro: save a few still steps (timelapse, floors, works, day → night) as an MP4: each step holds, then crossfades. */
export function VideoBtn({ name, n, draw, label = "Save as video", disabled }: { name: string; n: number; draw: (ctx: CanvasRenderingContext2D, k: number) => Promise<void>; label?: string; disabled?: boolean }) {
  const [p, setP] = useState<number | null>(null);
  return (
    <button className="pill wide" disabled={disabled || p !== null || n < 2} onClick={async () => { setP(0); try { await stepsVideo(name, n, draw, setP); } catch (e: any) { useStore.getState().set({ error: String(e.message || e) }); } finally { setP(null); } }}>
      {p !== null ? <><Loader2 size={15} className="spin" /> Encoding {Math.round(p * 100)}%</> : <><Film size={15} /> {label}</>}
    </button>
  );
}
