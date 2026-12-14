// Animated GIFs on the DS screens: decode once (gifuct-js), keep each full frame as a canvas,
// then draw whichever frame is current.
import { decompressFrames, parseGIF } from "gifuct-js";

export type Gif = { frames: HTMLCanvasElement[]; delays: number[]; total: number; w: number; h: number };

const cache = new Map<string, Promise<Gif | HTMLImageElement | null>>();

async function decode(url: string): Promise<Gif | null> {
  const buf = await fetch(url).then((r) => r.arrayBuffer());
  const gif = parseGIF(buf);
  const raw = decompressFrames(gif, true);
  const w = gif.lsd.width;
  const h = gif.lsd.height;
  const work = document.createElement("canvas");
  work.width = w;
  work.height = h;
  const wctx = work.getContext("2d")!;
  const patch = document.createElement("canvas");
  const pctx = patch.getContext("2d")!;
  const frames: HTMLCanvasElement[] = [];
  const delays: number[] = [];
  for (const f of raw) {
    patch.width = f.dims.width;
    patch.height = f.dims.height;
    pctx.putImageData(new ImageData(new Uint8ClampedArray(f.patch), f.dims.width, f.dims.height), 0, 0);
    wctx.drawImage(patch, f.dims.left, f.dims.top);
    const out = document.createElement("canvas");
    out.width = w;
    out.height = h;
    out.getContext("2d")!.drawImage(work, 0, 0);
    frames.push(out);
    delays.push(Math.max(20, f.delay || 100));
    if (f.disposalType === 2) wctx.clearRect(f.dims.left, f.dims.top, f.dims.width, f.dims.height);
  }
  return frames.length ? { frames, delays, total: delays.reduce((a, b) => a + b, 0), w, h } : null;
}

// a GIF (animated) or any other picture (still)
export function loadPicture(url: string, kind: "gif" | "photo") {
  let p = cache.get(url);
  if (!p) {
    p =
      kind === "gif"
        ? decode(url).catch(() => null)
        : new Promise((res) => {
            const i = new Image();
            i.crossOrigin = "anonymous";
            i.onload = () => res(i);
            i.onerror = () => res(null);
            i.src = url;
          });
    cache.set(url, p);
  }
  return p;
}

export function drawPicture(ctx: CanvasRenderingContext2D, pic: Gif | HTMLImageElement | HTMLCanvasElement, x: number, y: number, w: number, h: number) {
  if ("frames" in pic) {
    let t = performance.now() % pic.total;
    let i = 0;
    while (t > pic.delays[i] && i < pic.frames.length - 1) t -= pic.delays[i++];
    ctx.drawImage(pic.frames[i], x, y, w, h);
  } else ctx.drawImage(pic, x, y, w, h);
}
