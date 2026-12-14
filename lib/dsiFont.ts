// DSi-style system font, converted from TWiLight Menu++'s Default NFTR fonts (2-bit anti-aliased pixel glyphs)
// into public/fonts/dsi/{large,small}.png + .json by scripts/nftr2atlas.py.

export type FontSize = "large" | "small";

type Meta = {
  cellW: number;
  cellH: number;
  baseline: number;
  glyphs: Record<string, [number, number, number, number, number]>; // x, y, left, glyphW, advance
};

const fonts: Partial<Record<FontSize, { img: HTMLImageElement; meta: Meta }>> = {};
let onReady: () => void = () => {};

export function loadDsiFonts(ready: () => void) {
  onReady = ready;
  (["large", "small"] as FontSize[]).forEach(async (size) => {
    const meta: Meta = await fetch(`/fonts/dsi/${size}.json`).then((r) => r.json());
    const img = new Image();
    img.onload = () => {
      fonts[size] = { img, meta };
      onReady();
    };
    img.src = `/fonts/dsi/${size}.png`;
  });
}

export function hasDsiFont(size: FontSize) {
  return !!fonts[size];
}

export function measureDsi(str: string, size: FontSize) {
  const f = fonts[size];
  if (!f) return 0;
  let w = 0;
  for (const ch of str) {
    const g = f.meta.glyphs[ch.codePointAt(0)!] ?? f.meta.glyphs[63];
    if (g) w += g[4];
  }
  return w;
}

// draws white glyphs, then tints them; returns a canvas the size of the text
export function renderDsi(str: string, size: FontSize, color: string) {
  const f = fonts[size]!;
  const w = Math.max(1, measureDsi(str, size));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = f.meta.cellH;
  const ctx = c.getContext("2d")!;
  let x = 0;
  for (const ch of str) {
    const g = f.meta.glyphs[ch.codePointAt(0)!] ?? f.meta.glyphs[63];
    if (!g) continue;
    const [gx, gy, left, , adv] = g;
    ctx.drawImage(f.img, gx, gy, f.meta.cellW, f.meta.cellH, x + left, 0, f.meta.cellW, f.meta.cellH);
    x += adv;
  }
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, f.meta.cellH);
  return c;
}

// true if every character has a glyph in the atlas (otherwise callers fall back to a system font)
export function dsiCovers(str: string, size: FontSize) {
  const f = fonts[size];
  if (!f) return false;
  for (const ch of str) if (!f.meta.glyphs[ch.codePointAt(0)!]) return false;
  return true;
}
