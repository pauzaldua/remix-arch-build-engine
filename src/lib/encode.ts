/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Frame-exact H.264 MP4 in the browser: WebCodecs + mp4-muxer.
export async function encodeMp4(canvas: HTMLCanvasElement, n: number, fps: number, draw: (k: number) => Promise<void> | void, onProgress?: (p: number) => void) {
  const W = canvas.width, H = canvas.height, codec = "avc1.640033";
  if (typeof VideoEncoder === "undefined" || !(await VideoEncoder.isConfigSupported({ codec, width: W, height: H })).supported)
    throw new Error("This browser can't encode H.264 video (WebCodecs). Use a recent Chrome or Edge.");
  const { Muxer, ArrayBufferTarget } = await import("mp4-muxer");
  const muxer = new Muxer({ target: new ArrayBufferTarget(), video: { codec: "avc", width: W, height: H, frameRate: fps }, fastStart: "in-memory" });
  let fail: any = null;
  const enc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: (e) => (fail = e) });
  enc.configure({ codec, width: W, height: H, bitrate: W >= 1900 ? 16e6 : 9e6, framerate: fps });
  for (let k = 0; k < n; k++) {
    await draw(k);
    const f = new VideoFrame(canvas, { timestamp: Math.round(k * 1e6 / fps), duration: Math.round(1e6 / fps) });
    enc.encode(f, { keyFrame: k % (fps * 2) === 0 }); f.close(); onProgress?.(k / n);
    if (enc.encodeQueueSize > 8) await new Promise((ok) => setTimeout(ok, 5));
    else if (k % 8 === 0) await new Promise((ok) => setTimeout(ok, 0)); // let the UI breathe / show progress
    if (fail) throw fail;
  }
  await enc.flush(); muxer.finalize();
  return new Blob([(muxer.target as any).buffer], { type: "video/mp4" });
}

export function download(blob: Blob, name: string) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click();
}
