// Draws both DSi screens into 256x192 canvases. The 3D scene maps them onto the screen planes.
// Everything here is placeholder art in the DSi's layout; real assets replace the drawing calls later.

import { drawIcon } from "./icons";
import { frame, loadSprites, sprites } from "./sprites";
import { LAUNCH_DOTS_SIZE, LAUNCH_DOTS_XY } from "./launchDots";
import { CameraApp } from "./cameraApp";
import { PictoChatApp } from "./pictochatApp";
import { SoundApp } from "./soundApp";
import { FlipnoteApp } from "./flipnoteApp";
import {
  hasDsiFont,
  loadDsiFonts,
  measureDsi,
  renderDsi,
  type FontSize,
} from "./dsiFont";
import type { SoundName } from "./sound";

export const W = 256;
export const H = 192;
const SPACING = 64; // icon spacing on the real menu

export type CartId = "r4" | "anulog" | "brain" | "secret";
type Mode = "off" | "boot" | "exit" | "menu" | "launch" | "app";

// Timings: TWiLight Menu++'s DSi theme source (title/arm9/source/bootsplash.cpp,
// romsel_dsimenutheme/.../graphics.cpp, launchDots.cpp), checked against a melonDS capture of a real DSi.
// The DSi runs at 60 fps; the boot GIFs at 50 fps.
const FPS = 60;
const LOGO_END = 111 * 0.02; // top logo animation length; then it waits for input
const BOOT_SOUND_AT = 26 * 0.02; // jingle starts on logo frame 26
const EXIT_FADE = 25 / FPS; // fade to white after the tap
const MENU_FADE = 20 / FPS; // menu fades in from white ("slow fade"), then the icons drop
const BUBBLE_IN = 1.25; // name bubble + START frame appear (from the capture)
const PHOTO_IN = 0.9; // top-screen photo slides down (from the capture)
const LAUNCH = 36 / FPS; // launch dots run 36 frames
const LAUNCH_FADE = 0.45; // then white
// icon drop: start 165px up, 7px/frame down, gravity 0.375, restitution 0.37, 3 bounces
const DROP = { y0: -165, v0: 7, g: 0.375, e: 0.37 };
// delay patterns in frames for the 5 visible slots (left..right); one is picked at random each boot
const DROP_PATTERNS = [
  [6, 10, 14, 18, 22], // left to right
  [22, 18, 14, 10, 6], // right to left
  [14, 11, 8, 11, 14], // V
  [8, 11, 14, 11, 8], // inverted V
];
// H&S bottom GIF: frame 0 holds until the logo is done, then frames 1..37 loop (the prompt pulses)
const HS_DUR = [0.02, 0.02, 0.02, 0.02, 0.04, 0.04, 0.04, 0.04, 0.02, 0.02, 0.02, 0.02, 0.02, 0.04, 0.04, 0.04, 0.04, 0.04, 0.04, 0.02, 0.04, 0.04, 0.04, 0.04, 0.04, 0.04, 0.02, 0.02, 0.02, 0.02, 0.02, 0.04, 0.04, 0.04, 0.04, 0.02, 0.02, 0.02];

// launch dots: 12 dots orbiting the selected box over 36 frames (positions and sizes per frame)
// from TWiLight Menu++ launchDots.cpp, matched to the real DSi

function dropOffset(frames: number) {
  // replay the physics frame by frame (cheap: at most ~60 steps)
  let y = DROP.y0;
  let v = DROP.v0;
  let bounces = 0;
  for (let f = 0; f < frames && bounces < 3; f++) {
    v += DROP.g;
    if (y + v >= 0) {
      y = 0;
      v *= -DROP.e;
      bounces++;
    } else y += v;
  }
  return bounces >= 3 ? 0 : Math.floor(y);
}

function hsFrame(t: number) {
  // t = seconds since the prompt started looping
  const loop = HS_DUR.slice(1).reduce((a, b) => a + b, 0);
  let r = t % loop;
  for (let i = 1; i < HS_DUR.length; i++) {
    if (r < HS_DUR[i]) return i;
    r -= HS_DUR[i];
  }
  return HS_DUR.length - 1;
}

const easeOutBack = (x: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

const CARTS: Record<CartId, { title: string; text: string; by?: string }> = {
  r4: {
    title: "Everything I've Ever Made",
    by: "Projects",
    text: "Everything I've made. Hackathons, apps, builds: Unseen Steps, Wise LifeSwitch, LinerNotes, the fairy wand...",
  },
  anulog: {
    title: "anulog",
    by: "Visuals + the suit",
    text: "Music + movement. The suit, my visualisers, the rhythm engine.",
  },
  brain: {
    title: "Brain Training",
    by: "Research",
    text: "Read letters through simulated phosphenes, then read the paper.",
  },
  secret: {
    title: "100m",
    by: "???",
    text: "Slide left and right as fast as you can.",
  },
};

// "by" is shown under the title on the menu: what the app is, in portfolio terms (the site nav uses the same words)
// ordered by what a visitor should see first: my work, then the fun stuff, then settings
const APPS: { id: string; title: string; text: string; by?: string }[] = [
  { id: "cart", title: "", text: "" },
  {
    id: "sound",
    title: "Sound",
    by: "Visuals + music",
    text: "My EMG visuals with their songs, what I'm listening to, and a live visualiser for any song you search.",
  },
  {
    id: "browser",
    title: "Notes",
    by: "Writing",
    text: "My writing. Opens like the DSi Browser; full posts live on Substack.",
  },
  {
    id: "pictochat",
    title: "PictoChat",
    by: "Guestbook",
    text: "Guestbook. Leave a doodle, a photo or a GIF.",
  },
  {
    id: "camera",
    title: "Camera",
    by: "Photos",
    text: "Photobooth + album: my photos, gigs, KCL Robotics media.",
  },
  {
    id: "flipnote",
    title: "Flipnote",
    by: "Build logs",
    text: "Build logs, played as flipbooks.",
  },
  {
    id: "settings",
    title: "System Settings",
    by: "About + CV + contact",
    text: "About, CV, contact. Credits: menu theme + font from TWiLight Menu++ (GPL-3), sounds via The Sounds Resource.",
  },
];

// mock-up posts (placeholders until the real ones go up)
type BView = "home" | "list" | "post" | "info";

const SETTINGS: { title: string; lines: string[]; link?: string }[] = [
  {
    title: "About me",
    lines: ["Anusha Upadhyay", "AI student at King's College London.", "I build tech for music, movement", "and the people who use it:", "an EMG suit, a bionic eye encoder,", "visuals controlled by my muscles."],
  },
  { title: "CV", lines: ["My CV opens as a PDF.", "", "Press A or tap Open."], link: "https://www.linkedin.com/in/anushaisawesome" },
  {
    title: "Contact",
    lines: ["email  anushaupadhyay89@gmail.com", "linkedin  /in/anushaisawesome", "github  anushaisawesome", "instagram  @anushaisawesome", "", "Press A or tap Open to email me."],
    link: "mailto:anushaupadhyay89@gmail.com",
  },
  {
    title: "Credits",
    lines: ["Menu theme, font, boot and timings:", "TWiLight Menu++ (GPL-3).", "Sounds, icons, frames: The Sounds", "Resource / The Spriters Resource.", "PictoChat UI: ayunpictojava.", "Full list in the GitHub README."],
  },
];

const POSTS = [
  {
    title: "Becoming the soul in the machine",
    date: "Dec 2026",
    blurb: "The essay from my CreaTech application.",
    body: "Placeholder: this is where the CreaTech essay goes. On the real site this page shows the start of the post, and the button underneath opens the full version on Substack.",
    url: "https://substack.com",
  },
  {
    title: "Visuals controlled by my muscles",
    date: "Nov 2026",
    blurb: "How the EMG suit drives the visualisers.",
    body: "Placeholder: build write-up for the suit and the visualisers.",
    url: "https://substack.com",
  },
  {
    title: "Stress-testing bionic eye encoders",
    date: "Dec 2026",
    blurb: "What the phosphene paper found, simply.",
    body: "Placeholder: plain-English version of the paper.",
    url: "https://substack.com",
  },
  {
    title: "Building this website",
    date: "Jan 2027",
    blurb: "A wine-red DSi XL, rebuilt in a browser.",
    body: "Placeholder: how this site was made.",
    url: "https://substack.com",
  },
];

// my DSi camera photos (public/album/000-292.jpg, brightened + sized to the frame window)
const ALBUM_COUNT = 293;
const albumCache = new Map<number, HTMLImageElement>();
function albumPhoto(i: number) {
  let img = albumCache.get(i);
  if (!img) {
    img = new Image();
    img.src = `/album/${String(i).padStart(3, "0")}.jpg`;
    albumCache.set(i, img);
  }
  return img.complete && img.naturalWidth ? img : null;
}

const textCache = new Map<string, HTMLCanvasElement>();

function textSprite(str: string, color: string, size: FontSize = "large") {
  const key = `${str}|${color}|${size}`;
  const hit = textCache.get(key);
  if (hit) return hit;
  if (hasDsiFont(size)) {
    // real DSi-style glyphs with their 2-bit anti-aliasing
    const c = renderDsi(str, size, color);
    textCache.set(key, c);
    return c;
  }
  const m = document.createElement("canvas").getContext("2d")!;
  m.font = "16px NDS12";
  const w = Math.max(1, Math.ceil(m.measureText(str).width) + 2);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = 18;
  const ctx = c.getContext("2d")!;
  ctx.font = "16px NDS12";
  ctx.textBaseline = "top";
  ctx.fillStyle = color;
  ctx.fillText(str, 0, 1);
  // hard pixel edges: no anti-aliasing on a 256x192 screen
  const img = ctx.getImageData(0, 0, w, 18);
  for (let i = 3; i < img.data.length; i += 4)
    img.data[i] = img.data[i] > 110 ? 255 : 0;
  ctx.putImageData(img, 0, 0);
  textCache.set(key, c);
  return c;
}

function textWidth(str: string, size: FontSize = "large") {
  return hasDsiFont(size)
    ? measureDsi(str, size)
    : textSprite(str, "#000").width - 2;
}

export const TOP_SCALE = 4;

function wrap(str: string, maxW: number, size: FontSize = "large") {
  const words = str.split(" ");
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (textWidth(next, size) > maxW && line) {
      lines.push(line);
      line = w;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

// shorten to fit, with "..."
function fit(str: string, maxW: number, size: FontSize = "large") {
  if (textWidth(str, size) <= maxW) return str;
  let t = str;
  while (t.length > 1 && textWidth(t + "...", size) > maxW) t = t.slice(0, -1);
  return t + "...";
}

type Para = { s: string; c: string; size?: FontSize; align?: "left" | "center" };

function box(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  edge: string,
) {
  // 1px rounded corners, DSi panel style
  ctx.fillStyle = edge;
  ctx.fillRect(x + 1, y, w - 2, h);
  ctx.fillRect(x, y + 1, w, h - 2);
  ctx.fillStyle = fill;
  ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
}

export class ScreenUI {
  top: HTMLCanvasElement;
  bottom: HTMLCanvasElement;
  mode: Mode = "off";
  t = 0;
  sel = 0;
  scroll = 0;
  cart: CartId = "r4";
  openApp = 0;
  // the album plays in a shuffled order (a fresh shuffle each visit, no repeats until every photo has shown)
  private albumOrder = (() => {
    const a = Array.from({ length: ALBUM_COUNT }, (_, i) => i);
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  })();
  private albumPos = 0;
  photo = this.albumOrder[0];
  photoT = 0;
  onSound: (s: SoundName) => void = () => {};
  onMusic: (track: string | null) => void = () => {};
  private bootSounded = false;
  private dropPattern = DROP_PATTERNS[2];
  private browserView: BView = "home";
  private listKind: "all" | "favs" | "history" = "all";
  private bSel = 0; // highlighted button (d-pad + A)
  private favs = new Set<number>();
  private history: number[] = [];
  private infoPage: "help" | "about" = "help";
  settingsPage: number | null = null;
  private settingsSel = 0;
  private moving = false;
  private camera: CameraApp | null = null;
  private picto: PictoChatApp | null = null;
  private flip: FlipnoteApp | null = null;
  private soundApp: SoundApp | null = null;
  // true while an app wants stylus drags (so the DS doesn't tilt)
  // the touch screen takes drags (menu scroll, swipe back, drawing) instead of tilting the DS
  get wantsDrag() {
    return this.mode === "menu" || this.mode === "app";
  }
  private drag: { x0: number; y0: number; y: number } | null = null;
  private menuDrag: { x0: number; scroll0: number } | null = null;
  // long text on the top screen scrolls, like the DSi Browser: drag the bottom screen or use the d-pad
  private topScroll = 0;
  private topScrollMax = 0;
  private scrollKey = "";
  private dragY: number | null = null;
  private landT = 99; // seconds since the selection last landed
  private post = 0;

  constructor() {
    this.top = document.createElement("canvas");
    this.bottom = document.createElement("canvas");
    this.bottom.width = W;
    this.bottom.height = H;
    // the top screen is kept at 4x so video and visualisers stay sharp; the UI is still drawn on the
    // 256x192 grid (nearest-neighbour), so menus and text look exactly as before
    this.top.width = W * TOP_SCALE;
    this.top.height = H * TOP_SCALE;
    document.fonts?.load("16px NDS12").then(() => textCache.clear());
    loadDsiFonts(() => textCache.clear());
    loadSprites();
  }

  powerOn() {
    this.mode = "boot";
    this.t = 0;
    this.bootSounded = false;
  }

  skipToMenu() {
    this.go("menu");
    this.t = 10; // no entry animation
  }

  setCart(id: CartId) {
    this.cart = id;
  }

  private go(mode: Mode) {
    if (this.mode === "app" && mode !== "app") {
      this.camera?.close();
      this.picto?.close();
      this.soundApp?.close();
    }
    this.mode = mode;
    this.t = 0;
    if (mode === "app" && APPS[this.openApp].id === "camera") {
      this.camera ??= new CameraApp((n) => this.onSound(n));
      void this.camera.open();
    }
    if (mode === "app" && APPS[this.openApp].id === "pictochat") {
      this.picto ??= new PictoChatApp((n) => this.onSound(n));
      this.picto.open();
    }
    if (mode === "app" && APPS[this.openApp].id === "sound") {
      this.soundApp ??= new SoundApp(
        (n) => this.onSound(n),
        (m) => this.onMusic(m),
        { text: (ctx, str, x, y, c, a, size) => this.text(ctx, str, x, y, c, a, size), width: (str, size) => textWidth(str, size) },
      );
      this.soundApp.open();
    }
    if (mode === "app" && APPS[this.openApp].id === "flipnote") {
      this.flip ??= new FlipnoteApp((n) => this.onSound(n));
      this.flip.open();
    }
    // background music follows the screen, like the real thing
    if (mode === "menu") this.onMusic("menu");
    else if (mode === "app") {
      const id = APPS[this.openApp].id;
      this.onMusic(
        id === "camera" ? "camera-take" : id === "settings" ? "settings" : id === "flipnote" ? "flipnote-intro" : id === "sound" ? "sound-startup" : null,
      );
    } else this.onMusic(null);
  }

  // x, y in bottom-screen pixels
  tap(x: number, y: number) {
    if (this.mode === "off") return;
    if (this.mode === "boot") {
      if (this.t > LOGO_END) {
        this.onSound("decide");
        this.go("exit");
      }
    } else if (this.mode === "menu") {
      if (y > 166) {
        // arrow buttons on the scroll bar
        if (x < 32) this.key("left");
        else if (x > 224) this.key("right");
        else {
          const target = Math.round(((x - 32) / (224 - 32)) * (APPS.length - 1));
          if (target !== this.sel) {
            this.sel = Math.max(0, Math.min(APPS.length - 1, target));
            this.moving = true;
            this.onSound("move");
          }
        }
        return;
      }
      const centre = 128 + (this.sel - this.scroll) * SPACING;
      const hit = Math.round(this.sel + (x - centre) / SPACING);
      if (y > 81 && y < 161 && hit >= 0 && hit < APPS.length) {
        if (hit === this.sel) this.key("a");
        else {
          this.sel = hit;
          this.moving = true;
          this.onSound("move");
        }
      }
    } else if (this.mode === "app") {
      if (APPS[this.openApp].id === "browser") return this.tapBrowser(x, y);
      if (APPS[this.openApp].id === "settings") return this.tapSettings(x, y);
      if (APPS[this.openApp].id === "flipnote" && this.flip) {
        if (this.flip.tap(x, y) === "exit") this.key("b");
        return;
      }
      if (APPS[this.openApp].id === "sound" && this.soundApp) {
        if (this.soundApp.tap(x, y) === "exit") this.key("b");
        return;
      }
      if (APPS[this.openApp].id === "pictochat" && this.picto) {
        if (this.picto.tap(x, y) === "exit") this.key("b");
        return;
      }
      if (APPS[this.openApp].id === "camera" && this.camera) {
        const r = this.camera.tap(x, y);
        if (r === "exit") this.key("b");
        if (r === "chat") {
          // hand the photo to PictoChat, the way a DSi photo would go into a message
          const photo = this.camera.finished();
          this.camera.close();
          this.picto ??= new PictoChatApp((n) => this.onSound(n));
          this.openApp = APPS.findIndex((a) => a.id === "pictochat");
          this.go("app");
          this.picto.attachPhoto(photo);
        }
        return;
      }
      if (y > 140) this.key("b");
    }
  }

  stroke(x: number, y: number, phase: "down" | "move" | "up") {
    if (!this.wantsDrag) return;
    if (this.mode === "menu") return this.menuStroke(x, phase);
    const id = APPS[this.openApp].id;
    // drawing apps take every drag
    if (id === "pictochat") return this.picto?.stroke(x, y, phase);
    if (id === "flipnote" && this.flip?.drawing) return this.flip.stroke(x, y, phase);
    if (id === "camera" && this.camera?.drawing) return this.camera.stroke(x, y, phase);
    if (id === "sound" && this.soundApp) {
      const r = this.soundApp.stroke(x, y, phase);
      if (r === "back") this.key("b");
      if (r) return;
    }
    // everywhere else: vertical drags scroll long text, a swipe right goes back
    if (phase === "down") {
      this.drag = { x0: x, y0: y, y };
      return;
    }
    if (!this.drag) return;
    if (phase === "move") {
      if (this.topScrollMax > 0) this.scrollTop(this.drag.y - y);
      this.drag.y = y;
      return;
    }
    const dx = x - this.drag.x0;
    const dy = y - this.drag.y0;
    this.drag = null;
    if (dx > 50 && Math.abs(dy) < dx * 0.7) this.key("b");
  }

  // a drag released anywhere (even off the DS) still ends: the menu snaps to the nearest icon
  endDrag() {
    const wasMenuDrag = !!this.menuDrag;
    this.menuDrag = null;
    this.drag = null;
    if (wasMenuDrag && this.mode === "menu") {
      this.sel = Math.round(Math.max(0, Math.min(APPS.length - 1, this.scroll)));
      this.moving = true;
    }
  }

  // dragging the icon row scrolls the menu, like flicking it on a real DSi
  private menuStroke(x: number, phase: "down" | "move" | "up") {
    if (phase === "down") {
      this.menuDrag = { x0: x, scroll0: this.scroll };
      return;
    }
    if (!this.menuDrag) return;
    if (phase === "move") {
      const s = Math.max(0, Math.min(APPS.length - 1, this.menuDrag.scroll0 - (x - this.menuDrag.x0) / SPACING));
      this.scroll = s;
      const n = Math.round(s);
      if (n !== this.sel) {
        this.sel = n;
        this.onSound("move");
      }
      this.moving = true;
      return;
    }
    this.endDrag(); // let go: it eases onto the nearest icon and lands with the START frame
  }

  // physical keyboard typing goes to PictoChat while it's open
  typeKey(e: KeyboardEvent) {
    if (this.mode === "app" && APPS[this.openApp].id === "pictochat" && this.picto) {
      this.picto.keyboard(e);
      return true;
    }
    return false;
  }

  // the physical buttons, as the DSi menu uses them
  button(b: "up" | "down" | "left" | "right" | "a" | "b" | "x" | "y" | "l" | "r" | "start" | "select" | "power") {
    if (this.mode === "off") {
      if (b === "power") this.powerOn();
      return;
    }
    if (b === "power") {
      // a short press goes back to the DSi Menu (a soft reset), like the real one
      if (this.mode === "app" || this.mode === "launch") {
        this.camera?.close();
        this.onSound("back");
        this.go("exit");
      }
      return;
    }
    if (this.mode === "boot") {
      if (b !== "select") this.key("a");
      return;
    }
    if (this.mode === "menu") {
      if (b === "left" || b === "right" || b === "a" || b === "b") return this.key(b);
      if (b === "start") return this.key("a");
      if (b === "l" || b === "r") {
        // L / R on the menu open the camera (the "L Camera  Camera R" tabs)
        const cam = APPS.findIndex((a) => a.id === "camera");
        this.sel = cam;
        this.scroll = cam;
        return this.key("a");
      }
      return this.onSound("scrollEnd");
    }
    if (this.mode !== "app") return;
    const id = APPS[this.openApp].id;
    if (id === "camera" && this.camera && (b === "a" || b === "l" || b === "r")) return void this.camera.shoot();
    if (id === "sound" && this.soundApp?.button(b)) return;
    if ((b === "up" || b === "down") && this.topScrollMax > 0) return this.scrollTop(b === "up" ? -28 : 28);
    if (id === "browser" && (b === "up" || b === "down" || b === "left" || b === "right")) return this.browserMove(b);
    if (id === "browser" && b === "a") return this.browserA();
    if (id === "settings" && (b === "up" || b === "down")) return this.settingsMove(b === "up" ? -1 : 1);
    if (id === "settings" && b === "a") return this.settingsA();
    if (b === "b" || b === "start") return this.key("b");
  }

  private scrollTop(d: number) {
    this.topScroll = Math.max(0, Math.min(this.topScrollMax, this.topScroll + d));
  }

  // wraps paragraphs into the area y0..y1 of the top screen; scrolls when they don't fit, with a scroll bar
  private scrollText(top: CanvasRenderingContext2D, key: string, y0: number, y1: number, paras: Para[]) {
    if (key !== this.scrollKey) {
      this.scrollKey = key;
      this.topScroll = 0;
    }
    const rows: (Para & { y: number })[] = [];
    let y = 0;
    for (const p of paras) {
      const size = p.size ?? "small";
      const lh = size === "small" ? 14 : 17;
      if (!p.s) {
        y += lh / 2;
        continue;
      }
      for (const l of wrap(p.s, 228, size)) {
        rows.push({ ...p, s: l, size, y });
        y += lh;
      }
    }
    const view = y1 - y0;
    this.topScrollMax = Math.max(0, Math.ceil(y - view + 4));
    this.topScroll = Math.min(this.topScroll, this.topScrollMax);
    top.save();
    top.beginPath();
    top.rect(0, y0, W, view);
    top.clip();
    for (const r of rows) {
      const ry = y0 + r.y - this.topScroll;
      if (ry < y0 - 20 || ry > y1) continue;
      this.text(top, r.s, r.align === "center" ? 124 : 12, ry, r.c, r.align ?? "left", r.size);
    }
    top.restore();
    if (this.topScrollMax > 0) {
      // scroll bar on the right edge
      top.fillStyle = "#d9dde3";
      top.fillRect(249, y0, 4, view);
      const th = Math.max(16, (view * view) / (view + this.topScrollMax));
      top.fillStyle = "#f0388c";
      top.fillRect(249, y0 + (this.topScroll / this.topScrollMax) * (view - th), 4, th);
    }
  }

  // the site's "home": back to the DSi menu from anywhere (no DS knowledge needed)
  goHome() {
    if (this.mode === "menu") return;
    if (this.mode !== "app" && this.mode !== "launch") return;
    this.onSound("back");
    this.go("menu");
  }

  // the site nav: jump straight to an app from anywhere
  openById(id: string) {
    const i = APPS.findIndex((a) => a.id === id);
    if (i < 0 || this.mode === "off" || this.mode === "boot") return false;
    if (this.mode === "app" && this.openApp === i) return true;
    if (this.mode === "app") this.go("menu");
    this.sel = i;
    this.scroll = i;
    this.openApp = i;
    this.browserView = "home";
    this.settingsPage = null;
    this.onSound("select");
    this.go("launch");
    return true;
  }

  // which app the visitor is on (open, or selected on the menu), for the site nav
  get currentId() {
    if (this.mode === "app" || this.mode === "launch") return APPS[this.openApp].id;
    if (this.mode === "menu") return APPS[this.sel].id;
    return null;
  }

  powerOff() {
    if (this.mode === "off") {
      this.powerOn();
      return;
    }
    this.camera?.close();
    this.soundApp?.close();
    this.onMusic(null);
    this.mode = "off";
    this.t = 0;
  }

  key(k: "left" | "right" | "a" | "b") {
    if (this.mode === "boot" && k === "a") return this.tap(0, 0);
    if (this.mode === "menu") {
      if (k === "left" || k === "right") {
        const next = this.sel + (k === "left" ? -1 : 1);
        if (next < 0 || next >= APPS.length) this.onSound("scrollEnd");
        else {
          this.sel = next;
          this.moving = true;
          this.onSound("move");
        }
      } else if (k === "a") {
        this.openApp = this.sel;
        this.browserView = "home";
        this.settingsPage = null;
        this.onSound("select");
        this.go("launch");
      }
    } else if (this.mode === "app" && k === "a" && APPS[this.openApp].id === "camera") {
      this.camera?.shoot();
    } else if (this.mode === "app" && k === "b" && APPS[this.openApp].id === "flipnote" && this.flip?.back()) {
      return;
    } else if (this.mode === "app" && k === "b" && APPS[this.openApp].id === "browser" && this.browserView !== "home") {
      this.goBrowser(this.browserView === "post" ? "list" : "home");
    } else if (this.mode === "app" && k === "b" && APPS[this.openApp].id === "settings" && this.settingsPage !== null) {
      this.settingsPage = null;
      this.onSound("back");
    } else if (this.mode === "app" && k === "b") {
      this.onSound("back");
      this.go("menu");
    }
  }

  update(dt: number) {
    this.t += dt;
    if (!this.menuDrag) this.scroll += (this.sel - this.scroll) * Math.min(1, dt * 14);
    this.landT += dt;
    if (this.moving && !this.menuDrag && Math.abs(this.scroll - this.sel) < 0.03) {
      // landed: START frame pops back in with the frame sound (TWiLight: stop sound + zoom 0,1,2,1,0)
      this.moving = false;
      this.scroll = this.sel;
      this.landT = 0;
      this.onSound("startFrame");
    }
    this.photoT += dt;
    if (this.photoT > 7) {
      this.photoT = 0;
      this.albumPos = (this.albumPos + 1) % ALBUM_COUNT;
      this.photo = this.albumOrder[this.albumPos];
      albumPhoto(this.albumOrder[(this.albumPos + 1) % ALBUM_COUNT]); // preload the next one
    }
    if (this.mode === "boot") {
      // the jingle and the logo animation start together (the "i" lands on the twinkle)
      if (!this.bootSounded && this.t >= BOOT_SOUND_AT) {
        this.bootSounded = true;
        this.onSound("boot");
      }
    }
    if (this.mode === "exit" && this.t > EXIT_FADE) {
      this.dropPattern = DROP_PATTERNS[Math.floor(Math.random() * DROP_PATTERNS.length)];
      this.go("menu");
    }
    if (this.mode === "launch" && this.t > LAUNCH + LAUNCH_FADE) this.go("app");
    this.draw();
  }

  private draw() {
    const top = this.top.getContext("2d")!;
    const bot = this.bottom.getContext("2d")!;
    top.setTransform(TOP_SCALE, 0, 0, TOP_SCALE, 0, 0);
    top.imageSmoothingEnabled = false;
    this.topScrollMax = 0;
    bot.imageSmoothingEnabled = false;
    switch (this.mode) {
      case "off":
        top.fillStyle = bot.fillStyle = "#000";
        top.fillRect(0, 0, W, H);
        bot.fillRect(0, 0, W, H);
        break;
      case "boot":
        this.drawBoot(top, bot);
        break;
      case "exit": {
        // the boot screens fade to white, then hold
        this.drawBoot(top, bot, true);
        const a = clamp01(this.t / EXIT_FADE);
        top.fillStyle = bot.fillStyle = `rgba(248,248,248,${a})`;
        top.fillRect(0, 0, W, H);
        bot.fillRect(0, 0, W, H);
        break;
      }
      case "launch": {
        const f = Math.floor(this.t * FPS);
        this.drawMenuTop(top);
        this.drawMenuBottom(bot, Math.min(f, 40) * 5);
        const dots = sprites.launchDot;
        if (dots && f < 36)
          for (let i = 0; i < 12; i++) {
            const size = LAUNCH_DOTS_SIZE[f]?.[i];
            if (!size) continue;
            bot.drawImage(dots, 0, size * 16, 16, 16, LAUNCH_DOTS_XY[f][i][0], LAUNCH_DOTS_XY[f][i][1], 16, 16);
          }
        const a = clamp01((this.t - LAUNCH * 0.5) / LAUNCH_FADE);
        top.fillStyle = bot.fillStyle = `rgba(248,248,248,${a})`;
        top.fillRect(0, 0, W, H);
        bot.fillRect(0, 0, W, H);
        break;
      }
      case "menu":
        this.drawMenuTop(top);
        this.drawMenuBottom(bot);
        if (this.t < MENU_FADE) {
          // fade in from white
          top.fillStyle = bot.fillStyle = `rgba(255,255,255,${1 - this.t / MENU_FADE})`;
          top.fillRect(0, 0, W, H);
          bot.fillRect(0, 0, W, H);
        }
        break;
      case "app":
        this.drawApp(top, bot);
        break;
    }
  }

  private text(
    ctx: CanvasRenderingContext2D,
    str: string,
    x: number,
    y: number,
    color: string,
    align: "left" | "center" | "right" = "left",
    size: FontSize = "large",
  ) {
    const s = textSprite(str, color, size);
    const w = hasDsiFont(size) ? s.width : s.width - 2;
    const ox =
      align === "center"
        ? Math.round(x - w / 2)
        : align === "right"
          ? x - w
          : x;
    ctx.drawImage(s, ox, y);
  }

  private drawBoot(top: CanvasRenderingContext2D, bot: CanvasRenderingContext2D, settled = false) {
    const t = settled ? 99 : this.t;
    // top: boot logo animation (111 frames at 50 fps) + the Nintendo logo at (67,142), as on the console
    top.fillStyle = "#ffffff";
    top.fillRect(0, 0, W, H);
    const f = Math.min(110, Math.floor(t / 0.02));
    const sheet = sprites.bootSheet;
    if (sheet) top.drawImage(sheet, (f % 8) * W, Math.floor(f / 8) * H, W, H, 0, 0, W, H);
    if (sprites.nintendoPx) {
      top.globalAlpha = clamp01(t / 0.4);
      top.drawImage(sprites.nintendoPx, 67, 142);
      top.globalAlpha = 1;
    }
    // bottom: the health and safety screen (frame 0 until the logo lands, then the prompt pulses)
    bot.fillStyle = "#ffffff";
    bot.fillRect(0, 0, W, H);
    const hs = sprites.hsSheet;
    if (hs) {
      const hf = t < LOGO_END ? 0 : hsFrame(t - LOGO_END);
      bot.globalAlpha = clamp01(t / 0.3);
      bot.drawImage(hs, (hf % 8) * W, Math.floor(hf / 8) * H, W, H, 0, 0, W, H);
      bot.globalAlpha = 1;
    }
  }

  private drawMenuTop(ctx: CanvasRenderingContext2D) {
    // entry: the framed photo drops in from above with a small overshoot, then the status row appears
    const tm = this.mode === "menu" ? this.t : 99;
    const drop = clamp01((tm - PHOTO_IN) / 0.3);
    const dy = Math.round(-200 * (1 - easeOutBack(drop)));
    const statusA = clamp01((tm - PHOTO_IN - 0.15) / 0.15);
    ctx.fillStyle = "#f8f8f8";
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.translate(0, dy);
    // photo from the album sits in the frame's window (24,24)-(232,180)
    const ph = albumPhoto(this.photo);
    ctx.fillStyle = "#d9dadd";
    ctx.fillRect(24, 24, 208, 156);
    if (ph) ctx.drawImage(ph, 24, 24, 208, 156);
    if (this.photoT < 0.12) {
      ctx.fillStyle = `rgba(255,255,255,${1 - this.photoT / 0.12})`;
      ctx.fillRect(24, 24, 208, 156);
    }
    if (sprites.top) ctx.drawImage(sprites.top, 0, 0);
    else {
      ctx.fillStyle = "#fbfbfb";
      ctx.fillRect(0, 0, W, 24);
    }
    ctx.restore();
    if (dy < -150) {
      // photo still above the screen: only the plain background shows
      ctx.fillStyle = "#f8f8f8";
      ctx.fillRect(0, 0, W, H);
    }
    ctx.globalAlpha = statusA;
    // status row: volume, name in profile pink, date + time, battery
    frame(ctx, "volume", 16, 0, 4, 5);
    this.text(ctx, "Anusha", 22, 2, "#f0388c");
    const d = new Date();
    const date = d.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "2-digit",
    });
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    this.text(
      ctx,
      `${date} ${hh}${d.getSeconds() % 2 ? ":" : " "}${mm}`,
      230,
      2,
      "#3b3b42",
      "right",
    );
    frame(ctx, "battery", 16, 0, 235, 5);
    // L / R camera tabs
    this.text(ctx, "L Camera", 6, 176, "#5a5d66");
    this.text(ctx, "Camera R", 250, 176, "#5a5d66", "right");
    ctx.globalAlpha = 1;
  }

  private drawMenuBottom(ctx: CanvasRenderingContext2D, launchLift = 0) {
    const launching = launchLift > 0;
    // entry: "Nintendo DSi Menu" in grey while the icons drop in, then the bubble + START frame fade in
    const bubbleA = clamp01((this.t - BUBBLE_IN) / 0.12);
    if (sprites.bottomPlain) ctx.drawImage(sprites.bottomPlain, 0, 0);
    else {
      ctx.fillStyle = "#f6f6f6";
      ctx.fillRect(0, 0, W, H);
    }
    if (bubbleA < 1) {
      ctx.globalAlpha = clamp01((this.t - 0.1) / 0.3) * (1 - bubbleA);
      this.text(ctx, "Nintendo DSi Menu", 128, 30, "#b4b6bb", "center");
      ctx.globalAlpha = 1;
    }
    ctx.globalAlpha = bubbleA;
    if (sprites.bottom) ctx.drawImage(sprites.bottom, 0, 0);
    // bubble: title lines + publisher, centred in the bubble (y 6..72)
    const cur = this.appTitle(this.sel);
    const lines = [...wrap(cur.title, 228).slice(0, 2).map((l) => fit(l, 228)), ...(cur.by ? [cur.by] : [])].slice(
      0,
      3,
    );
    const y0 = Math.round(40 - lines.length * 8);
    lines.forEach((l, i) =>
      this.text(ctx, l, 128, y0 + i * 16, "#3a3a3f", "center"),
    );
    ctx.globalAlpha = 1;

    // icon boxes, 64px apart; on entry each drops in from above, nearest the selection first
    for (let i = 0; i < APPS.length; i++) {
      const cx = Math.round(128 + (i - this.scroll) * SPACING);
      if (cx < -40 || cx > W + 40) continue;
      // drop-in physics after the fade from white; only the 5 visible slots animate
      const slot = i - this.sel + 2;
      const delay = slot >= 0 && slot < 5 ? this.dropPattern[slot] : 0;
      const frames = Math.floor((this.mode === "menu" ? this.t - MENU_FADE : 99) * FPS) - delay;
      if (frames < 0) continue;
      const lift = dropOffset(frames) - (launching && i === this.sel ? launchLift : 0);
      ctx.save();
      ctx.translate(0, lift);
      this.drawIconBox(ctx, i, cx);
      ctx.restore();
    }
    // selection: pink START border (left half + mirrored right half) and START text
    if (bubbleA > 0 && !launching) {
      ctx.globalAlpha = bubbleA;
      // the frame stays put in the middle while icons slide under it (like my DSi), and pulses when one lands
      const zf = this.moving ? 0 : [0, 1, 2, 1, 0][Math.min(4, Math.floor(this.landT * FPS))];
      frame(ctx, "startBorder", 80, zf, 96, 81);
      frame(ctx, "startBorder", 80, zf, 128, 81, true);
      frame(ctx, "startText", 16, 1, 96, 143);
      ctx.globalAlpha = 1;
    }

    // scroll bar from the real menu, with the window showing where you are
    if (sprites.scrollbar) ctx.drawImage(sprites.scrollbar, 0, 170);
    const wx = Math.round(
      22 + (this.scroll / (APPS.length - 1)) * (256 - 44 - 29),
    );
    if (sprites.scrollWindow) ctx.drawImage(sprites.scrollWindow, wx, 170);
  }

  private drawIconBox(ctx: CanvasRenderingContext2D, i: number, cx: number) {
    const id = this.appIcon(i);
    if (APPS[i].id === "cart" && sprites.cardInserted) {
      // the Game Card slot: dark card frame with the card's icon inside
      ctx.drawImage(sprites.cardInserted, cx - 24, 86);
      drawIcon(ctx, id, cx - 16, 93);
      return;
    }
    // System Settings has its own dark box with the wrench (second frame of the sheet)
    if (id === "settings" && frame(ctx, "settings", 64, 1, cx - 32, 85)) return;
    if (!frame(ctx, "box", 64, 0, cx - 32, 85))
      box(ctx, cx - 24, 89, 48, 48, "#ffffff", "#b9bdc6");
    // real menu icons: Flipnote animates through its frames like on the console
    if (id === "flipnote" && sprites.iconFlipnote) {
      const fr = Math.floor(performance.now() / 180) % 7;
      ctx.drawImage(sprites.iconFlipnote, 1 + fr * 33, 1, 32, 32, cx - 16, 97, 32, 32);
      return;
    }
    if (id === "camera" && sprites.iconCameraAnim) {
      // the lens tiles cycle colour when selected (frames captured from a real DSi menu, 30 fps)
      const fr = Math.floor(performance.now() / 33) % 21;
      return void ctx.drawImage(sprites.iconCameraAnim, fr * 32, 0, 32, 32, cx - 16, 97, 32, 32);
    }
    if (id === "camera" && sprites.iconCamera) return void ctx.drawImage(sprites.iconCamera, cx - 16, 97);
    if (id === "pictochat" && sprites.iconPictochatAnim) {
      // read off a close-up video of my DSi at 60 fps: the face is a little TV. its picture jumps sideways
      // (box widens, 1.5 faces show) or up (the next face shows below, darker), two positions each, ~7 frames apiece.
      // frames: 0 plain, 1 blush, 2 antenna, 3-4 sideways, 5-6 upward
      const SEQ: [number, number][] = [[0, 0.5], [3, 0.12], [4, 0.12], [0, 0.4], [2, 0.8], [0, 0.9], [5, 0.13], [6, 0.15], [0, 0.5], [2, 0.9], [0, 0.6], [1, 1.4], [0, 0.4]];
      let t = (performance.now() / 1000) % SEQ.reduce((a, [, d]) => a + d, 0);
      let fr = 0;
      for (const [f, d] of SEQ) {
        if (t < d) {
          fr = f;
          break;
        }
        t -= d;
      }
      return void ctx.drawImage(sprites.iconPictochatAnim, fr * 32, 0, 32, 32, cx - 16, 97, 32, 32);
    }
    if (id === "pictochat" && sprites.iconPictochat) return void ctx.drawImage(sprites.iconPictochat, cx - 16, 97);
    if (id === "sound" && sprites.iconSound) {
      // the real Sound icon (the parakeet), animated like on the menu
      const fr = Math.floor(performance.now() / 160) % 8;
      ctx.drawImage(sprites.iconSound, 1 + fr * 33, 1, 32, 32, cx - 16, 97, 32, 32);
      return;
    }
    if (id === "browser" && sprites.iconBrowser) {
      // the real Web icon, animated like on the menu
      const fr = Math.floor(performance.now() / 160) % 8;
      ctx.drawImage(sprites.iconBrowser, 1 + fr * 33, 1, 32, 32, cx - 16, 97, 32, 32);
      return;
    }
    drawIcon(ctx, id, cx - 16, 97);
  }

  // ---------- Notes: my blog, dressed as the DSi Browser ----------
  // home = the Browser's start menu (from my DSi), index = my notes page, post = one post

  // ---- Notes (the DSi Browser) ----
  private browserButtons(): { r: [number, number, number, number]; go: () => void }[] {
    const v = this.browserView;
    if (v === "home")
      return [
        { r: [8, 30, 240, 28], go: () => this.openList("all") },
        { r: [8, 64, 240, 28], go: () => window.open("https://substack.com", "_blank", "noopener") },
        { r: [8, 98, 240, 28], go: () => this.openList("favs") },
        { r: [8, 132, 76, 26], go: () => this.openInfo("help") },
        { r: [90, 132, 76, 26], go: () => this.openInfo("about") },
        { r: [172, 132, 76, 26], go: () => this.openList("history") },
        { r: [4, 171, 120, 19], go: () => this.key("b") },
        { r: [132, 171, 120, 19], go: () => this.closeApp() },
      ];
    if (v === "list")
      return [
        ...this.listItems().map((p, i) => ({ r: [8, 26 + i * 36, 240, 30] as [number, number, number, number], go: () => this.openPost(p) })),
        { r: [4, 171, 120, 19], go: () => this.goBrowser("home") },
        { r: [132, 171, 120, 19], go: () => this.closeApp() },
      ];
    if (v === "post")
      return [
        { r: [8, 60, 240, 30], go: () => this.toggleFav() },
        { r: [8, 98, 240, 30], go: () => window.open(POSTS[this.post].url, "_blank", "noopener") },
        { r: [4, 171, 120, 19], go: () => this.goBrowser("list") },
        { r: [132, 171, 120, 19], go: () => this.closeApp() },
      ];
    return [
      { r: [4, 171, 120, 19], go: () => this.goBrowser("home") },
      { r: [132, 171, 120, 19], go: () => this.closeApp() },
    ];
  }

  private listItems() {
    const ids = this.listKind === "favs" ? [...this.favs] : this.listKind === "history" ? [...this.history].reverse() : POSTS.map((_, i) => i);
    return ids.slice(0, 4);
  }

  private openList(k: "all" | "favs" | "history") {
    this.listKind = k;
    this.goBrowser("list");
  }

  private openInfo(p: "help" | "about") {
    this.infoPage = p;
    this.goBrowser("info");
  }

  private openPost(i: number) {
    this.post = i;
    this.history = [...this.history.filter((h) => h !== i), i];
    this.goBrowser("post");
  }

  private toggleFav() {
    if (this.favs.has(this.post)) this.favs.delete(this.post);
    else this.favs.add(this.post);
    this.onSound("decide");
  }

  private closeApp() {
    this.onSound("back");
    this.go("menu");
  }

  private tapBrowser(x: number, y: number) {
    const btn = this.browserButtons().find(({ r }) => x >= r[0] && x < r[0] + r[2] && y >= r[1] && y < r[1] + r[3]);
    btn?.go();
  }

  private browserMove(d: "up" | "down" | "left" | "right") {
    const n = this.browserButtons().length;
    this.bSel = (this.bSel + (d === "up" || d === "left" ? -1 : 1) + n) % n;
    this.onSound("move");
  }

  private browserA() {
    this.browserButtons()[this.bSel]?.go();
  }

  private goBrowser(v: BView) {
    this.browserView = v;
    this.bSel = 0;
    this.onSound(v === "home" ? "back" : "decide");
  }

  // ---- System Settings: about, CV, contact, credits ----
  private settingsMove(d: number) {
    if (this.settingsPage !== null) return;
    this.settingsSel = (this.settingsSel + d + SETTINGS.length) % SETTINGS.length;
    this.onSound("move");
  }

  private settingsA() {
    if (this.settingsPage === null) {
      this.settingsPage = this.settingsSel;
      this.onSound("decide");
    } else if (SETTINGS[this.settingsPage].link) window.open(SETTINGS[this.settingsPage].link, "_blank", "noopener");
  }

  private tapSettings(x: number, y: number) {
    if (y > 166) {
      if (this.settingsPage !== null) {
        if (x < 128) {
          this.settingsPage = null;
          this.onSound("back");
        } else this.settingsA();
      } else this.closeApp();
      return;
    }
    if (this.settingsPage === null) {
      const i = Math.floor((y - 20) / 36);
      if (i >= 0 && i < SETTINGS.length) {
        this.settingsSel = i;
        this.settingsA();
      }
    }
  }

  private drawSettings(top: CanvasRenderingContext2D, bot: CanvasRenderingContext2D) {
    top.fillStyle = bot.fillStyle = "#f1f3f6";
    top.fillRect(0, 0, W, H);
    bot.fillRect(0, 0, W, H);
    top.fillStyle = "#5a5f68";
    top.fillRect(0, 0, W, 22);
    this.text(top, "System Settings", 128, 3, "#ffffff", "center");
    if (this.settingsPage === null) {
      ["Touch a setting to look at it.", "", "This is where I keep the", "boring-but-useful stuff."].forEach((l, i) => this.text(top, l, 128, 60 + i * 18, "#3b3b42", "center", "small"));
      SETTINGS.forEach((st, i) => {
        box(bot, 8, 20 + i * 36, 240, 30, i === this.settingsSel ? "#ffe2ef" : "#ffffff", i === this.settingsSel ? "#f0388c" : "#9fb4c8");
        this.text(bot, st.title, 128, 27 + i * 36, "#2b2b33", "center");
      });
      this.browserTabs(bot, "Back", "");
      return;
    }
    const st = SETTINGS[this.settingsPage];
    this.text(top, st.title, 128, 30, "#2b2b33", "center");
    this.scrollText(top, `settings${this.settingsPage}`, 52, 188, st.lines.map((l) => ({ s: l, c: "#3b3b42", align: "center" as const })));
    this.browserTabs(bot, "Back", st.link ? "Open" : "");
  }

  private dsiButton(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, label: string, color: string, glyph?: (c: CanvasRenderingContext2D) => void) {
    box(ctx, x, y, w, h, "#ffffff", "#9fb4c8");
    ctx.fillStyle = "#e9eef3";
    ctx.fillRect(x + 1, y + h - 5, w - 2, 4);
    glyph?.(ctx);
    this.text(ctx, label, x + (glyph ? 30 : w / 2), y + Math.round(h / 2) - 8, color, glyph ? "left" : "center");
  }

  private browserTabs(ctx: CanvasRenderingContext2D, left: string, right: string) {
    ctx.fillStyle = "#c9ced6";
    ctx.fillRect(0, 168, W, 24);
    box(ctx, 4, 171, 120, 19, "#bfe3f7", "#6aa8d0");
    this.text(ctx, left, 64, 172, "#1f6fa8", "center", "small");
    box(ctx, 132, 171, 120, 19, "#eef0f3", "#aab0b8");
    this.text(ctx, right, 192, 172, "#6b7078", "center", "small");
  }

  private drawBrowser(top: CanvasRenderingContext2D, bot: CanvasRenderingContext2D) {
    top.fillStyle = "#f1f3f6";
    top.fillRect(0, 0, W, H);
    bot.fillStyle = "#e6e9ee";
    bot.fillRect(0, 0, W, H);
    const sel = this.browserButtons()[this.bSel]?.r;

    if (this.browserView === "home") {
      box(top, 10, 10, 236, 172, "#f7f8fa", "#b8c0c9");
      top.fillStyle = "#2f8fdc";
      top.beginPath();
      top.moveTo(128, 30);
      top.lineTo(146, 48);
      top.lineTo(110, 48);
      top.fill();
      top.fillRect(114, 48, 28, 18);
      top.fillStyle = "#fff";
      top.fillRect(124, 53, 8, 7);
      ["These are my notes: essays,", "build write-ups and things", "I'm thinking about.", "", "Tap Start Page to read."].forEach((l, i) =>
        this.text(top, l, 128, 80 + i * 17, "#2b2b33", "center", "small"),
      );
      this.dsiButton(bot, 8, 30, 240, 28, "Start Page", "#2b2b33", (c) => {
        c.fillStyle = "#2f8fdc";
        c.fillRect(16, 40, 10, 9);
        c.beginPath();
        c.moveTo(21, 34);
        c.lineTo(28, 41);
        c.lineTo(14, 41);
        c.fill();
      });
      this.dsiButton(bot, 8, 64, 240, 28, "Read on Substack", "#3a9a3a", (c) => {
        c.fillStyle = "#3a9a3a";
        c.fillRect(15, 72, 12, 2);
        c.fillRect(15, 77, 12, 2);
        c.fillRect(15, 82, 12, 6);
      });
      this.dsiButton(bot, 8, 98, 240, 28, "Favourites", "#e06a2a", (c) => {
        c.fillStyle = "#f2a22a";
        c.beginPath();
        for (let k = 0; k < 10; k++) {
          const r = k % 2 ? 4 : 9;
          const a = -Math.PI / 2 + (k * Math.PI) / 5;
          c.lineTo(21 + r * Math.cos(a), 112 + r * Math.sin(a));
        }
        c.fill();
      });
      this.dsiButton(bot, 8, 132, 76, 26, "Help", "#1f6fa8");
      this.dsiButton(bot, 90, 132, 76, 26, "About", "#1f6fa8");
      this.dsiButton(bot, 172, 132, 76, 26, "History", "#1f6fa8");
      this.browserTabs(bot, "DSi Menu", "Close");
    } else {
      // a small "web page" on the top screen
      top.fillStyle = "#ffffff";
      top.fillRect(0, 14, W, H - 14);
      top.fillStyle = "#3c3f45";
      top.fillRect(0, 0, W, 14);
      const path = this.browserView === "post" ? `/post/${this.post + 1}` : this.browserView === "list" ? (this.listKind === "all" ? "" : `/${this.listKind}`) : `/${this.infoPage}`;
      this.text(top, `notes.anusha.is${path}`, 4, -1, "#e6e6e6", "left", "small");

      if (this.browserView === "list") {
        const title = { all: "anusha's notes", favs: "Favourites", history: "History" }[this.listKind];
        top.fillStyle = "#7a1029";
        top.fillRect(0, 14, W, 30);
        this.text(top, title, 10, 21, "#ffffff");
        const items = this.listItems();
        if (!items.length)
          this.text(top, this.listKind === "favs" ? "Nothing starred yet. Open a note and favourite it." : "Notes you open show up here.", 10, 56, "#8a8f99", "left", "small");
        items.forEach((pi, i) => {
          const p = POSTS[pi];
          const y = 50 + i * 34;
          this.text(top, fit(p.title, 236, "small"), 10, y, "#1d1d22", "left", "small");
          this.text(top, fit(`${p.date} · ${p.blurb}`, 236, "small"), 10, y + 14, "#8a8f99", "left", "small");
        });
        items.forEach((pi, i) => this.dsiButton(bot, 8, 26 + i * 36, 240, 30, fit(POSTS[pi].title, 224), "#2b2b33"));
        this.text(bot, items.length ? "Pick a note" : "", 128, 4, "#5a5f68", "center", "small");
        this.browserTabs(bot, "Back", "Close");
      } else if (this.browserView === "post") {
        const p = POSTS[this.post];
        this.text(top, fit(p.title, 236), 10, 20, "#7a1029");
        this.text(top, p.date, 10, 38, "#8a8f99", "left", "small");
        this.scrollText(top, `post${this.post}`, 54, 188, p.body.split("\n").map((s) => ({ s, c: "#1d1d22" })));
        this.text(bot, fit(p.title, 240, "small"), 128, 24, "#2b2b33", "center", "small");
        if (this.topScrollMax > 0) this.text(bot, "drag here or use the d-pad to scroll", 128, 140, "#8a8f99", "center", "small");
        this.dsiButton(bot, 8, 60, 240, 30, this.favs.has(this.post) ? "★ In Favourites" : "☆ Add to Favourites", "#e06a2a");
        this.dsiButton(bot, 8, 98, 240, 30, "Read the full post on Substack", "#3a9a3a");
        this.browserTabs(bot, "All notes", "Close");
      } else {
        const help = ["Tap a button, or use the d-pad", "and A. B goes back a page.", "", "Start Page lists all my notes.", "Star a note to find it in", "Favourites. History shows what", "you've opened."];
        const about = ["My writing lives on Substack.", "This browser shows the start", "of each note; the full post", "opens on Substack.", "", "Mostly building, research and", "the stuff in between."];
        top.fillStyle = "#7a1029";
        top.fillRect(0, 14, W, 30);
        this.text(top, this.infoPage === "help" ? "Help" : "About", 10, 21, "#ffffff");
        this.scrollText(top, `info${this.infoPage}`, 50, 188, (this.infoPage === "help" ? help : about).map((s) => ({ s, c: "#1d1d22" })));
        this.browserTabs(bot, "Back", "Close");
      }
    }
    // d-pad highlight
    if (sel) {
      bot.strokeStyle = "#f0388c";
      bot.lineWidth = 2;
      bot.strokeRect(sel[0] - 1, sel[1] - 1, sel[2] + 2, sel[3] + 2);
      bot.lineWidth = 1;
    }
  }

  private appTitle(i: number): { title: string; text: string; by?: string } {
    const a = APPS[i];
    return a.id === "cart" ? CARTS[this.cart] : a;
  }

  private appIcon(i: number) {
    return APPS[i].id === "cart" ? this.cart : APPS[i].id;
  }

  private drawApp(
    top: CanvasRenderingContext2D,
    bot: CanvasRenderingContext2D,
  ) {
    const id = APPS[this.openApp].id;
    if (id === "browser") this.drawBrowser(top, bot);
    else if (id === "settings") this.drawSettings(top, bot);
    else if (id === "camera" && this.camera) {
      const text = (str: string, x: number, y: number, c: string, a: "left" | "center" | "right" = "left", size: FontSize = "large") =>
        this.text(top, str, x, y, c, a, size);
      const textB = (str: string, x: number, y: number, c: string, a: "left" | "center" | "right" = "left", size: FontSize = "large") =>
        this.text(bot, str, x, y, c, a, size);
      this.camera.drawTop(top, text);
      this.camera.drawBottom(bot, textB, (x, y, w, h, label, on) => {
        box(bot, x, y, w, h, on ? "#ffd3e6" : "#ffffff", on ? "#f0388c" : "#9fb4c8");
        this.text(bot, label, x + w / 2, y + 2, "#2b2b33", "center", "small");
      });
    } else if (id === "flipnote" && this.flip) {
      const tx = (ctx: CanvasRenderingContext2D) => (str: string, x: number, y: number, c: string, a: "left" | "center" | "right" = "left", size: FontSize = "large") =>
        this.text(ctx, str, x, y, c, a, size);
      this.flip.update(1 / 60);
      this.flip.drawTop(top, tx(top));
      this.flip.drawBottom(bot, tx(bot));
    } else if (id === "pictochat" && this.picto) {
      this.picto.drawTop(top);
      this.picto.drawBottom(bot);
    } else if (id === "sound" && this.soundApp) {
      this.soundApp.drawTop(top);
      this.soundApp.drawBottom(bot);
    } else this.drawPlaceholderApp(top, bot);
    if (this.t < 0.3) {
      top.fillStyle = bot.fillStyle = `rgba(255,255,255,${1 - this.t / 0.3})`;
      top.fillRect(0, 0, W, H);
      bot.fillRect(0, 0, W, H);
    }
  }

  private drawPlaceholderApp(top: CanvasRenderingContext2D, bot: CanvasRenderingContext2D) {
    const a = this.appTitle(this.openApp);
    top.fillStyle = "#ffffff";
    top.fillRect(0, 0, W, H);
    top.fillStyle = "#7a1029";
    top.fillRect(0, 0, W, 22);
    this.text(top, a.title, 128, 3, "#ffffff", "center");
    drawIcon(top, this.appIcon(this.openApp), 112, 34);
    this.scrollText(top, `app${this.openApp}${this.cart}`, 74, 188, [{ s: a.text, c: "#3b3b42", size: "large", align: "center" }]);

    bot.fillStyle = "#f2f3f6";
    bot.fillRect(0, 0, W, H);
    this.text(bot, "coming soon", 128, 70, "#8a8f99", "center");
    box(bot, 88, 152, 80, 24, "#ffffff", "#aeb3bd");
    this.text(bot, "Back", 128, 156, "#2b2b33", "center");
  }
}
