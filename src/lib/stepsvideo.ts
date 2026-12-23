/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// A video from a few still steps (timelapse stages, floors, lights, renovation works): each step holds, then crossfades.
import { encodeMp4, download } from "./encode";
export async function stepsVideo(name: string, n: number, drawStep: (ctx: CanvasRenderingContext2D, k: number) => Promise<void>, onP?: (p: number) => void, hold = 0.9, fade = 0.4) {
  const stills: HTMLCanvasElement[] = [];
  for (let k = 0; k < n; k++) { const c = document.createElement("canvas"); await drawStep(c.getContext("2d")!, k); stills.push(c); onP?.((k + 1) / n * 0.3); }
  const a = stills[0].width / stills[0].height, W = a >= 1 ? 1920 : Math.round(1920 * a / 2) * 2, H = a >= 1 ? Math.round(1920 / a / 2) * 2 : 1920;
  const out = document.createElement("canvas"); out.width = W; out.height = H; const x = out.getContext("2d")!;
  const fps = 30, hf = Math.round(hold * fps), ff = Math.round(fade * fps), per = hf + ff, total = per * (n - 1) + Math.round(1.6 * fps);
  const blob = await encodeMp4(out, total, fps, (k) => {
    const i = Math.min(n - 1, Math.floor(k / per)), t = k - i * per;
    x.globalAlpha = 1; x.drawImage(stills[i], 0, 0, W, H);
    if (i < n - 1 && t >= hf) { x.globalAlpha = (t - hf) / ff; x.drawImage(stills[i + 1], 0, 0, W, H); x.globalAlpha = 1; }
  }, (p) => onP?.(0.3 + p * 0.7));
  download(blob, `${name}.mp4`);
}
/** Draw a still image into a step canvas at its own size. */
export async function drawImg(ctx: CanvasRenderingContext2D, url: string) {
  const im = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = bad; i.src = url; });
  ctx.canvas.width = im.naturalWidth; ctx.canvas.height = im.naturalHeight; ctx.drawImage(im, 0, 0);
}
