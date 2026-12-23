/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Pro exports for compositing: layered PSD, the passes as PNG, the AI depth as a float EXR.
import type { Render } from "../store";
import { loadImage, masked } from "./layers";
import { download } from "./encode";

const dirOf = (r: Render) => r.url.split("?")[0].replace(/\/[^/]+$/, "");
const exists = async (url: string) => { try { return (await fetch(url, { method: "HEAD" })).ok; } catch { return false; } };
function canvasOf(im: CanvasImageSource, W: number, H: number) { const c = document.createElement("canvas"); c.width = W; c.height = H; c.getContext("2d")!.drawImage(im, 0, 0, W, H); return c; }

/** Passes that exist for this render: massing gray + ID (what was sent), AI ID + depth (Layers), element matte (Renovate). */
export async function passesOf(r: Render) {
  const out: { name: string; url: string }[] = [];
  if (r.url.startsWith("/files/")) {
    const d = dirOf(r);
    for (const [n, u] of [["massing_gray", `${d}/gray.png`], ["massing_id", `${d}/id.png`]] as const) if (r.volumes?.length && (await exists(u))) out.push({ name: n, url: u });
  }
  if (r.analysis) out.push({ name: "ai_id", url: r.analysis.seg }, { name: "ai_depth", url: r.analysis.depth });
  else if (r.motion?.depth) out.push({ name: "ai_depth", url: r.motion.depth });
  if (r.parts) out.push({ name: "elements", url: r.parts });
  return out;
}

export async function exportPassesPng(r: Render) {
  const base = await loadImage(r.url); const W = base.naturalWidth, H = base.naturalHeight;
  for (const p of [{ name: "beauty", url: r.url }, ...(await passesOf(r))]) {
    const c = canvasOf(await loadImage(p.url), W, H);
    const b = await new Promise<Blob>((ok) => c.toBlob((x) => ok(x!), "image/png")); download(b, `${r.id}_${p.name}.png`);
    await new Promise((ok) => setTimeout(ok, 250)); // browsers drop rapid-fire downloads
  }
}

/** Layered PSD: beauty, clean plates and elements (with their alpha), and the passes as hidden layers. */
export async function exportPsd(r: Render) {
  const { writePsd } = await import("ag-psd");
  const base = await loadImage(r.url); const W = base.naturalWidth, H = base.naturalHeight;
  const children: any[] = [{ name: "Beauty (render)", canvas: canvasOf(base, W, H) }];
  for (const l of [...(r.layers ?? [])].sort((a, b) => (a.kind === "plate" ? 0 : 1) - (b.kind === "plate" ? 0 : 1))) { // plates under elements, like the app
    const [im, mk] = await Promise.all([loadImage(l.url), loadImage(l.mask)]);
    const c = l.kind === "plate" ? masked(im, mk, W, H, Math.max(2, W / 400), 0.6) : l.hasAlpha ? canvasOf(im, W, H) : masked(im, mk, W, H, 1, 0);
    children.push({ name: `${l.kind === "plate" ? "Clean plate" : "Element"}: ${l.name}`, canvas: c, hidden: !l.visible });
  }
  const passes = await passesOf(r);
  if (passes.length) children.push({ name: "Passes", opened: false, children: await Promise.all(passes.map(async (p) => ({ name: p.name, hidden: true, canvas: canvasOf(await loadImage(p.url), W, H) }))) });
  const buf = writePsd({ width: W, height: H, children: children.reverse() /* PSD lists top first */ } as any, { generateThumbnail: true });
  download(new Blob([buf], { type: "image/vnd.adobe.photoshop" }), `${r.id}_layers.psd`);
}

/** Single-channel float EXR (Z), uncompressed scanlines. AI depth: 1 = near, 0 = far (relative, not metres). */
export async function exportDepthExr(r: Render) {
  const url = r.analysis?.depth ?? r.motion?.depth; if (!url) throw new Error("No depth yet: make the AI passes in the Layers tab first.");
  const base = await loadImage(r.url); const W = base.naturalWidth, H = base.naturalHeight;
  const px = canvasOf(await loadImage(url), W, H).getContext("2d")!.getImageData(0, 0, W, H).data;
  const enc = new TextEncoder(); const parts: Uint8Array[] = [];
  const attr = (name: string, type: string, data: Uint8Array) => { const sz = new Uint8Array(4); new DataView(sz.buffer).setInt32(0, data.length, true); parts.push(enc.encode(`${name}\0${type}\0`), sz, data); };
  const i32 = (...v: number[]) => { const b = new Uint8Array(v.length * 4), d = new DataView(b.buffer); v.forEach((x, i) => d.setInt32(i * 4, x, true)); return b; };
  const f32 = (...v: number[]) => { const b = new Uint8Array(v.length * 4), d = new DataView(b.buffer); v.forEach((x, i) => d.setFloat32(i * 4, x, true)); return b; };
  parts.push(new Uint8Array([0x76, 0x2f, 0x31, 0x01]), i32(2));
  attr("channels", "chlist", new Uint8Array([...enc.encode("Z\0"), ...i32(2), 0, 0, 0, 0, ...i32(1, 1), 0]));
  attr("compression", "compression", new Uint8Array([0]));
  attr("dataWindow", "box2i", i32(0, 0, W - 1, H - 1)); attr("displayWindow", "box2i", i32(0, 0, W - 1, H - 1));
  attr("lineOrder", "lineOrder", new Uint8Array([0])); attr("pixelAspectRatio", "float", f32(1));
  attr("screenWindowCenter", "v2f", f32(0, 0)); attr("screenWindowWidth", "float", f32(1));
  parts.push(new Uint8Array([0]));
  const headLen = parts.reduce((a, p) => a + p.length, 0), line = 8 + W * 4, tableLen = H * 8;
  const table = new Uint8Array(tableLen), tv = new DataView(table.buffer);
  for (let y = 0; y < H; y++) tv.setBigUint64(y * 8, BigInt(headLen + tableLen + y * line), true);
  const data = new Uint8Array(H * line), dv = new DataView(data.buffer);
  for (let y = 0; y < H; y++) {
    const o = y * line; dv.setInt32(o, y, true); dv.setInt32(o + 4, W * 4, true);
    for (let x = 0; x < W; x++) { const k = (y * W + x) * 4; dv.setFloat32(o + 8 + x * 4, (0.299 * px[k] + 0.587 * px[k + 1] + 0.114 * px[k + 2]) / 255, true); }
  }
  download(new Blob([...parts, table, data] as BlobPart[], { type: "image/x-exr" }), `${r.id}_depth.exr`);
}
