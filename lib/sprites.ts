// Loads the DSi menu pieces (TWiLight Menu++ DSi theme, public/twilight-dsi) into canvases.
// Magenta #FF00FF is the transparent colour. Accent pieces get recoloured to my profile colour (pink).

const BASE = "/";

export const PINK = { dark: [140, 13, 76], mid: [240, 56, 140], light: [255, 255, 255] } as const;

const FILES = {
  top: "twilight-dsi/background_grit/top.png",
  bottom: "twilight-dsi/background_grit/bottom_bubble.png",
  bottomPlain: "twilight-dsi/background_grit/bottom.png",
  box: "twilight-dsi/grit/box.png",
  startBorder: "twilight-dsi/grit/start_border.png",
  startText: "twilight-dsi/grit/start_text.png",
  battery: "twilight-dsi/battery/battery4.png",
  volume: "twilight-dsi/volume/volume4.png",
  settings: "twilight-dsi/grit/icon_settings.png",
  // real DSi pieces (The Spriters Resource), see public/dsi-ui/README.md
  scrollbar: "dsi-ui/scrollbar.png",
  scrollWindow: "dsi-ui/scrollwindow.png",
  cardInserted: "dsi-ui/card-inserted.png",
  cardNone: "dsi-ui/card-none.png",
  iconSound: "dsi-ui/home-icon-sound.png",
  iconShop: "dsi-ui/home-icon-shop.png",
  iconBrowser: "dsi-ui/home-icon-browser.png",
  iconFlipnote: "dsi-ui/home-icon-flipnote.png",
  iconCamera: "dsi-ui/icon-camera.png",
  iconCameraAnim: "dsi-ui/icon-camera-anim.png",
  iconPictochatAnim: "dsi-ui/icon-pictochat-anim.png",
  flipFrog: "flipnote/frog.png",
  flipTitle: "flipnote/title.png",
  flipPaper: "flipnote/paper.png",
  flipView: "flipnote/view.png",
  flipEdit: "flipnote/edit.png",
  iconPictochat: "dsi-ui/icon-pictochat.png",
  bootSheet: "boot/dsi-boot-sheet.png",
  hsSheet: "boot/hs-sheet.png",
  nintendoPx: "boot/nintendo.png",
  launchDot: "boot/launch-dot.png",
  nintendo: "brand/Nintendo.svg",
} as const;

// grey pieces that take the profile colour
const TINTED = new Set<keyof typeof FILES>(["startBorder", "launchDot"]);
// pieces ripped in the red profile colour, shifted to pink
const RED_TO_PINK = new Set<keyof typeof FILES>(["scrollbar", "scrollWindow"]);
// logos drawn as dark grey print
const GREY = new Set<keyof typeof FILES>(["nintendo"]);

export type SpriteName = keyof typeof FILES;
export const sprites: Partial<Record<SpriteName, HTMLCanvasElement>> = {};

function lerp(a: readonly number[], b: readonly number[], t: number) {
  return a.map((v, i) => Math.round(v + (b[i] - v) * t));
}

function load(name: SpriteName) {
  const img = new Image();
  img.onload = () => {
    const c = document.createElement("canvas");
    const scale = FILES[name].endsWith(".svg") ? 200 / img.height : 1;
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    const ctx = c.getContext("2d")!;
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const d = ctx.getImageData(0, 0, c.width, c.height);
    const px = d.data;
    for (let i = 0; i < px.length; i += 4) {
      if (px[i] > 240 && px[i + 1] < 16 && px[i + 2] > 240) {
        px[i + 3] = 0;
        continue;
      }
      if (GREY.has(name) && px[i + 3] > 0) {
        // the logo is a red pill with white lettering; on the DSi it's grey lettering in a grey outline,
        // so keep the lettering (grey) and drop the red fill (the outline is drawn in screenUI)
        const white = px[i + 1] > 200 && px[i + 2] > 200;
        if (white) px[i] = px[i + 1] = px[i + 2] = 80;
        else px[i + 3] = 0;
        continue;
      }
      if (RED_TO_PINK.has(name) && px[i] > 140 && px[i] - px[i + 1] > 60 && px[i] - px[i + 2] > 40) {
        // saturated red -> the same shade of pink
        const k = px[i] / 255;
        px[i + 1] = Math.round(56 * k + (px[i + 1] - 0) * 0.6);
        px[i + 2] = Math.round(140 * k + px[i + 2] * 0.4);
        px[i] = Math.round(240 * k);
        continue;
      }
      if (TINTED.has(name)) {
        // grey shades -> pink shades, keeping highlights white
        const l = (px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11) / 255;
        const [r, g, b] = l < 0.55 ? lerp(PINK.dark, PINK.mid, l / 0.55) : lerp(PINK.mid, PINK.light, (l - 0.55) / 0.45);
        px[i] = r;
        px[i + 1] = g;
        px[i + 2] = b;
      }
    }
    ctx.putImageData(d, 0, 0);
    sprites[name] = c;
  };
  img.src = BASE + FILES[name];
}

let started = false;
export function loadSprites() {
  if (started) return;
  started = true;
  (Object.keys(FILES) as SpriteName[]).forEach(load);
}

// draw one frame from a vertical sprite strip
export function frame(
  ctx: CanvasRenderingContext2D,
  name: SpriteName,
  fh: number,
  index: number,
  x: number,
  y: number,
  flip = false,
) {
  const s = sprites[name];
  if (!s) return false;
  const w = s.width;
  if (flip) {
    ctx.save();
    ctx.translate(x + w, y);
    ctx.scale(-1, 1);
    ctx.drawImage(s, 0, index * fh, w, fh, 0, 0, w, fh);
    ctx.restore();
  } else ctx.drawImage(s, 0, index * fh, w, fh, x, y, w, fh);
  return true;
}
