// PictoChat, as my guestbook. Every button works like the real one: pen/eraser, big/small pen,
// the full keyboard (normal, shift, caps, accents, hiragana/katakana, symbols, emoji), SEND,
// copy back your last message, clear, and scroll through the log on the top screen.
// Hit boxes follow ayunami2000/ayunpictojava's measurements of the real layout.
// Messages stay on this device for now; a shared guestbook comes later.

import type { SoundName } from "./sound";
import { dsiCovers, hasDsiFont, measureDsi, renderDsi } from "./dsiFont";
import { drawPicture, loadPicture, type Gif } from "./gif";

const W = 256;
const H = 192;
// drawing area (the white box) inside drawui.png
const BOX = { x: 22, y: 12, w: 232, h: 90 };
const NAME = "you";
const LINE_Y = [7, 23, 39, 55, 71]; // text rows inside BOX, 16 px apart like the ruled lines
const FIRST_X = 48; // first line starts after the name tag
const LINE_X = 5;
const MAX_W = BOX.w - 8;

const K_NORMAL = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "-", "=", "q", "w", "e", "r", "t", "y", "u", "i", "o", "p", "BACKSPACE", "CAPS", "a", "s", "d", "f", "g", "h", "j", "k", "l", "ENTER", "SHIFT", "z", "x", "c", "v", "b", "n", "m", ",", ".", "/", ";", "'", " ", "[", "]"];
const K_CAPS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "-", "=", "Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P", "BACKSPACE", "CAPS", "A", "S", "D", "F", "G", "H", "J", "K", "L", "ENTER", "SHIFT", "Z", "X", "C", "V", "B", "N", "M", ",", ".", "/", ";", "'", " ", "[", "]"];
const K_SHIFT = ["!", "@", "#", "$", "%", "^", "&", "*", "(", ")", "_", "+", "Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P", "BACKSPACE", "CAPS", "A", "S", "D", "F", "G", "H", "J", "K", "L", "ENTER", "SHIFT", "Z", "X", "C", "V", "B", "N", "M", "<", ">", "?", ":", "~", " ", "{", "}"];
const K_ACCENTS = [" ", "ENTER", "BACKSPACE", "à", "ï", "ñ", "Í", "Ü", "á", "â", "ä", "è", "é", "ê", "ë", "ì", "í", "î", "ò", "ó", "ô", "ö", "œ", "ù", "ú", "û", "ü", "ç", "ß", "À", "Á", "Â", "Ä", "È", "É", "Ê", "Ë", "Ì", "Î", "Ï", "Ò", "Ó", "Ô", "Ö", "Œ", "Ù", "Ú", "Û", "Ç", "Ñ", "¡", "¿", "€", "¢", "£"];
const K_HIRA = [" ", "ENTER", "BACKSPACE", "HIRA", "KATA", "", "", "", "あ", "か", "さ", "た", "な", "は", "ま", "や", "ら", "わ", "い", "き", "し", "ち", "に", "ひ", "み", "ゆ", "り", "を", "う", "く", "す", "つ", "ぬ", "ふ", "む", "よ", "る", "ん", "え", "け", "せ", "て", "ね", "へ", "め", "！", "れ", "、", "お", "こ", "そ", "と", "の", "ほ", "も", "？", "ろ", "。", "－"];
const K_KATA = [" ", "ENTER", "BACKSPACE", "HIRA", "KATA", "", "", "", "ア", "カ", "サ", "タ", "ナ", "ハ", "マ", "ヤ", "ラ", "ワ", "イ", "キ", "シ", "チ", "ニ", "ヒ", "ミ", "ユ", "リ", "ヲ", "ウ", "ク", "ス", "ツ", "ヌ", "フ", "ム", "ヨ", "ル", "ン", "エ", "ケ", "セ", "テ", "ネ", "ヘ", "メ", "！", "レ", "、", "オ", "コ", "ソ", "ト", "ノ", "ホ", "モ", "？", "ロ", "。", "－"];
const K_SYMBOLS = [" ", "ENTER", "BACKSPACE", "!", "+", "「", "%", "^", "?", "&", "″", "'", "⁓", ":", ";", "@", "~", "_", "-", "*", "/", "×", "÷", "=", "→", "←", "↑", "↓", "」", "“", "”", "(", ")", "<", ">", "{", "}", "•", "♨", "〒", "#", "♭", "♪", "±", "$", "¢", "£", "\\", "°", "|", "／", "＼", "∞", "∴", "…", "™", "©", "®"];
const K_EMOJIS = [" ", "ENTER", "BACKSPACE", "1", "☸", "☰", "☶", "➔", "2", "3", "4", "5", "6", "7", "8", "9", "0", "=", "☹", "☺", "☻", "☼", "☁", "☂", "☃", "✉", "☎", "☄", "☱", "☲", "☳", "☴", "☵", "✜", "♠", "♦", "♥", "♣", "☷", "+", "-", "✫", "✲", "◇", "□", "△", "▽", "◎", "➕", "➖", "➗", "✬", "✱", "◆", "■", "▲", "▼", "✕"];

type Rect = [number, number, number, number];
const inR = (x: number, y: number, [rx, ry, rw, rh]: Rect) => x >= rx && x < rx + rw && y >= ry && y < ry + rh;

// normal keyboard (50 keys), in K_NORMAL order
const NORMAL_RECTS: Rect[] = [
  ...Array.from({ length: 12 }, (_, i): Rect => [26 + 16 * i, 105, 15, 14]),
  ...Array.from({ length: 10 }, (_, i): Rect => [35 + 16 * i, 120, 15, 15]),
  [195, 120, 25, 15],
  ...Array.from({ length: 10 }, (_, i): Rect => [26 + 16 * i, 136, 15, 15]),
  [186, 136, 34, 15],
  [24, 152, 25, 15],
  ...Array.from({ length: 10 }, (_, i): Rect => [50 + 16 * i, 152, 15, 15]),
  [58, 168, 15, 14],
  [74, 168, 15, 14],
  [90, 168, 79, 14],
  [170, 168, 15, 14],
  [186, 168, 15, 14],
];
// the other keyboards (59 keys): space, enter, backspace, left column, 5x10 grid, then one stray key
const OTHER_RECTS: Rect[] = [
  [202, 168, 18, 15],
  [202, 136, 18, 31],
  [202, 120, 18, 15],
  ...Array.from({ length: 5 }, (_, i): Rect => [24, 104 + 16 * i, 17, 15]),
  ...Array.from({ length: 50 }, (_, i): Rect => [42 + 16 * (i % 10), 104 + 16 * Math.floor(i / 10), 15, 15]),
  [202, 104, 18, 15],
];

type Mode = "normal" | "shift" | "caps" | "accents" | "hira" | "kata" | "symbols" | "emojis";
const OVERLAY: Partial<Record<Mode, string>> = {
  shift: "shift",
  caps: "caps",
  accents: "accents",
  hira: "japanese",
  kata: "japanese2",
  symbols: "symbols",
  emojis: "emojis",
};
const KEYS: Record<Mode, string[]> = {
  normal: K_NORMAL,
  shift: K_SHIFT,
  caps: K_CAPS,
  accents: K_ACCENTS,
  hira: K_HIRA,
  kata: K_KATA,
  symbols: K_SYMBOLS,
  emojis: K_EMOJIS,
};

type Pic = Gif | HTMLImageElement | HTMLCanvasElement;
// attachment shown on the right of a message: a photo from Camera, an uploaded picture, or a GIF
type Attachment = { kind: "gif" | "photo"; pic: Pic | null; w: number; h: number; url?: string; data?: string };
type Msg = { id?: string; name: string; pic: HTMLCanvasElement | HTMLImageElement; attach?: Attachment };
type GifResult = { url: string; w: number; h: number; pic: Pic | null };

// attachments fill the box height on the right, keeping their shape
const attachBox = (a: { w: number; h: number }) => {
  const h = BOX.h - 6;
  const w = Math.min(BOX.w * 0.55, Math.round((a.w / a.h) * h));
  return { x: BOX.w - w - 3, y: 3, w, h };
};

const NAME_KEY = "dsi-pictochat-name";

function img(src: string) {
  const i = new Image();
  i.src = src;
  return i;
}

function drawText(ctx: CanvasRenderingContext2D, str: string, x: number, y: number, color: string) {
  if (!str) return;
  if (hasDsiFont("small") && dsiCovers(str, "small")) ctx.drawImage(renderDsi(str, "small", color), x, y - 12);
  else {
    ctx.font = "12px sans-serif";
    ctx.fillStyle = color;
    ctx.textBaseline = "alphabetic";
    ctx.fillText(str, x, y);
  }
}

function textWidth(ctx: CanvasRenderingContext2D, str: string) {
  if (hasDsiFont("small") && dsiCovers(str, "small")) return measureDsi(str, "small");
  ctx.font = "12px sans-serif";
  return ctx.measureText(str).width;
}

export class PictoChatApp {
  private ui = img("/pictochat/drawui.png");
  private grid = img("/pictochat/intro_bg.png");
  private overlays: Record<string, HTMLImageElement> = {};
  private ink = document.createElement("canvas");
  private lines = ["", "", "", "", ""];
  private line = 0;
  private last: [number, number] | null = null;
  private eraser = false;
  private bigPen = true;
  private mode: Mode = "normal";
  private pressed: Rect | null = null;
  private pressedT = 0;
  private scroll = 0; // how many messages up from the newest
  private lastSent: { ink: HTMLCanvasElement; lines: string[]; attach?: Attachment } | null = null;
  private welcome: Msg;
  private log: Msg[] = [];
  private attach: Attachment | null = null;
  private name = "";
  private naming = false; // asking for a name before the first message
  private view: "chat" | "gifs" = "chat";
  private query = "";
  private gifs: GifResult[] = [];
  private gifStatus = "";
  private status = "";
  private statusT = 0;
  private poll: ReturnType<typeof setInterval> | null = null;

  constructor(private sound: (s: SoundName) => void) {
    this.ink.width = BOX.w;
    this.ink.height = BOX.h;
    for (const k of Object.values(OVERLAY)) this.overlays[k!] = img(`/pictochat/${k}.png`);
    this.welcome = this.textMsg("anusha", ["hi! this is my", "guestbook. draw, type,", "add a GIF, then SEND :)"]);
    this.log = [this.welcome];
    try {
      this.name = localStorage.getItem(NAME_KEY) ?? "";
    } catch {}
  }

  open() {
    this.sound("pc_start_app");
    this.view = "chat";
    this.naming = !this.name;
    void this.refresh();
    if (!this.poll) this.poll = setInterval(() => void this.refresh(), 20000);
  }

  close() {
    if (this.poll) clearInterval(this.poll);
    this.poll = null;
  }

  private say(msg: string) {
    this.status = msg;
    this.statusT = performance.now();
  }

  // ---------- shared guestbook ----------

  private async refresh() {
    try {
      const r = await fetch("/api/guestbook", { cache: "no-store" });
      if (!r.ok) return;
      const { messages } = (await r.json()) as { messages: { id: string; name: string; pic: string; attach?: { kind: "gif" | "photo"; url: string; w: number; h: number } }[] };
      const known = new Map(this.log.filter((m) => m.id).map((m) => [m.id, m]));
      const fresh: Msg[] = [];
      for (const m of messages) {
        const have = known.get(m.id);
        if (have) {
          fresh.push(have);
          continue;
        }
        const pic = new Image();
        pic.crossOrigin = "anonymous";
        pic.src = m.pic;
        const msg: Msg = { id: m.id, name: m.name, pic };
        if (m.attach) {
          const a: Attachment = { kind: m.attach.kind, pic: null, w: m.attach.w, h: m.attach.h, url: m.attach.url };
          void loadPicture(m.attach.url, m.attach.kind).then((p) => (a.pic = p));
          msg.attach = a;
        }
        fresh.push(msg);
      }
      const hadNew = fresh.length > this.log.length - 1 && this.log.length > 1;
      this.log = [this.welcome, ...fresh];
      if (hadNew) this.sound("pc_receive");
    } catch {
      // offline: the log just stays local
    }
  }

  // ---------- attachments ----------

  // a photo handed over from the Camera app
  attachPhoto(photo: HTMLCanvasElement) {
    this.attach = { kind: "photo", pic: photo, w: photo.width, h: photo.height, data: photo.toDataURL("image/jpeg", 0.85) };
    this.view = "chat";
    this.say("photo added. write something and SEND");
  }

  private pickUpload() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/gif,image/png,image/jpeg,image/webp";
    input.onchange = () => {
      const f = input.files?.[0];
      if (!f) return;
      if (f.size > 3_000_000) return this.say("that file is too big (3 MB max)");
      const reader = new FileReader();
      reader.onload = () => {
        const data = reader.result as string;
        const isGif = f.type === "image/gif";
        void loadPicture(data, isGif ? "gif" : "photo").then((pic) => {
          if (!pic) return this.say("couldn't open that picture");
          const w = "frames" in pic ? pic.w : pic.width;
          const h = "frames" in pic ? pic.h : pic.height;
          this.attach = { kind: isGif ? "gif" : "photo", pic, w, h, data };
          this.view = "chat";
          this.sound("pc_retrieve");
        });
      };
      reader.readAsDataURL(f);
    };
    input.click();
  }

  private async searchGifs() {
    this.gifStatus = "searching...";
    this.gifs = [];
    try {
      const r = await fetch(`/api/gifs?q=${encodeURIComponent(this.query)}`);
      const j = await r.json();
      if (j.error === "no-key") {
        this.gifStatus = "GIF search isn't switched on yet. Upload one instead.";
        return;
      }
      this.gifs = (j.gifs as { url: string; w: number; h: number }[]).map((g) => ({ ...g, pic: null }));
      this.gifs.forEach((g) => void loadPicture(g.url, "gif").then((p) => (g.pic = p)));
      this.gifStatus = this.gifs.length ? "" : "no GIFs found";
    } catch {
      this.gifStatus = "couldn't reach GIF search";
    }
  }

  // ---------- drawing ----------

  private tagWidth(name: string) {
    return Math.max(40, Math.ceil(textWidth(this.ink.getContext("2d")!, name)) + 8);
  }

  private firstX(name: string) {
    return Math.max(FIRST_X, this.tagWidth(name) + 6);
  }

  private nameTag(ctx: CanvasRenderingContext2D, x: number, y: number, name: string) {
    const w = this.tagWidth(name);
    ctx.fillStyle = "#dbe6f6";
    ctx.fillRect(x, y, w, 15);
    ctx.strokeStyle = "#7d9cc9";
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, 14);
    drawText(ctx, name, x + 3, y + 12, "#1f4f9a");
  }

  // the message box (name tag, ink, text), without the attachment so GIFs can keep moving
  private composeBox(name: string, ink: HTMLCanvasElement, lines: string[]) {
    const c = document.createElement("canvas");
    c.width = BOX.w;
    c.height = BOX.h;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, BOX.w, BOX.h);
    ctx.strokeStyle = "#e3e6ea";
    for (const y of [16, 32, 48, 64, 80]) {
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(BOX.w, y + 0.5);
      ctx.stroke();
    }
    ctx.drawImage(ink, 0, 0);
    lines.forEach((l, i) => drawText(ctx, l, i === 0 ? this.firstX(name) : LINE_X, LINE_Y[i] + 6, "#1d1d22"));
    this.nameTag(ctx, 2, 1, name);
    return c;
  }

  private drawAttach(ctx: CanvasRenderingContext2D, a: Attachment | null | undefined, ox: number, oy: number) {
    if (!a) return;
    const r = attachBox(a);
    ctx.fillStyle = "#e9ebef";
    ctx.fillRect(ox + r.x - 1, oy + r.y - 1, r.w + 2, r.h + 2);
    if (a.pic) drawPicture(ctx, a.pic, ox + r.x, oy + r.y, r.w, r.h);
    else drawText(ctx, "...", ox + r.x + r.w / 2 - 6, oy + r.y + r.h / 2, "#8a8f99");
    if (a.kind === "gif") {
      ctx.fillStyle = "rgba(0,0,0,0.55)";
      ctx.fillRect(ox + r.x + 1, oy + r.y + 1, 18, 9);
      ctx.fillStyle = "#ffffff";
      ctx.font = "7px sans-serif";
      ctx.fillText("GIF", ox + r.x + 3, oy + r.y + 8);
    }
  }

  private textMsg(name: string, lines: string[]): Msg {
    const blank = document.createElement("canvas");
    blank.width = BOX.w;
    blank.height = BOX.h;
    return { name, pic: this.composeBox(name, blank, ["", ...lines].slice(0, 5)) };
  }

  drawTop(ctx: CanvasRenderingContext2D) {
    ctx.fillStyle = "#f4f4f4";
    ctx.fillRect(0, 0, W, H);
    if (this.grid.complete) ctx.drawImage(this.grid, 0, 0, W, H, 0, 0, W, H);
    // newest at the bottom; scrolling moves up through older ones
    let y = H - 4;
    const end = this.log.length - 1 - this.scroll;
    for (let i = end; i >= 0 && y > -BOX.h; i--) {
      y -= BOX.h + 4;
      const m = this.log[i];
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(12, y, BOX.w, BOX.h);
      if (!(m.pic instanceof HTMLImageElement) || m.pic.complete) ctx.drawImage(m.pic, 12, y);
      this.drawAttach(ctx, m.attach, 12, y);
      ctx.strokeStyle = "#6b7280";
      ctx.strokeRect(12.5, y + 0.5, BOX.w - 1, BOX.h - 1);
    }
  }

  private pill(ctx: CanvasRenderingContext2D, r: Rect, label: string) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(r[0], r[1], r[2], r[3]);
    ctx.strokeStyle = "#6b7280";
    ctx.strokeRect(r[0] + 0.5, r[1] + 0.5, r[2] - 1, r[3] - 1);
    ctx.fillStyle = "#1d1d22";
    ctx.font = "8px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(label, r[0] + r[2] / 2, r[1] + r[3] - 2);
    ctx.textAlign = "left";
  }

  drawBottom(ctx: CanvasRenderingContext2D) {
    ctx.fillStyle = "#eeeeee";
    ctx.fillRect(0, 0, W, H);
    if (this.ui.complete) ctx.drawImage(this.ui, 0, 0);
    const ov = OVERLAY[this.mode];
    if (ov && this.overlays[ov]?.complete) ctx.drawImage(this.overlays[ov], 0, 0);

    if (this.view === "gifs") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(BOX.x, BOX.y, BOX.w, BOX.h);
      drawText(ctx, `GIF search: ${this.query}`, BOX.x + 4, BOX.y + 12, "#1d1d22");
      this.gifs.forEach((g, i) => {
        const x = BOX.x + 4 + (i % 4) * 57;
        const y = BOX.y + 18 + Math.floor(i / 4) * 36;
        ctx.fillStyle = "#e9ebef";
        ctx.fillRect(x, y, 54, 34);
        if (g.pic) drawPicture(ctx, g.pic, x, y, 54, 34);
      });
      if (this.gifStatus) drawText(ctx, this.gifStatus, BOX.x + 4, BOX.y + 44, "#8a8f99");
      this.pill(ctx, [170, 1, 34, 10], "Upload");
      this.pill(ctx, [206, 1, 34, 10], "Back");
      drawText(ctx, "type, then SEND to search", BOX.x + 4, BOX.y + BOX.h - 2, "#8a8f99");
    } else {
      ctx.drawImage(this.composeBox(this.naming ? "name?" : this.name || NAME, this.ink, this.naming ? [this.lines[0], "", "type your name,", "then press SEND", ""] : this.lines), BOX.x, BOX.y);
      this.drawAttach(ctx, this.attach, BOX.x, BOX.y);
      if (Math.floor(performance.now() / 400) % 2) {
        const cx = BOX.x + (this.line === 0 ? this.firstX(this.naming ? "name?" : this.name || NAME) : LINE_X) + textWidth(ctx, this.lines[this.line]);
        ctx.fillStyle = "#1d1d22";
        ctx.fillRect(cx + 1, BOX.y + LINE_Y[this.line] - 5, 1, 12);
      }
      if (!this.naming) {
        this.pill(ctx, [170, 1, 34, 10], "GIF");
        this.pill(ctx, [206, 1, 34, 10], this.attach ? "Remove" : "Upload");
      }
    }
    if (this.status && performance.now() - this.statusT < 3000) {
      ctx.fillStyle = "rgba(31,79,154,0.92)";
      ctx.fillRect(BOX.x, BOX.y + BOX.h - 14, BOX.w, 14);
      drawText(ctx, this.status, BOX.x + 4, BOX.y + BOX.h - 2, "#ffffff");
    }
    // which tool, pen size and keyboard are active
    ctx.strokeStyle = "#f0388c";
    ctx.lineWidth = 2;
    ctx.strokeRect(2, this.eraser ? 52 : 38, 14, 13);
    ctx.strokeRect(2, this.bigPen ? 71 : 86, 14, 14);
    const modeY = { normal: 107, shift: 107, caps: 107, accents: 124, hira: 141, kata: 141, symbols: 158, emojis: 175 }[this.mode];
    ctx.strokeRect(2, modeY, 14, 14);
    ctx.lineWidth = 1;
    if (this.pressed && performance.now() - this.pressedT < 120) {
      ctx.fillStyle = "rgba(0,0,0,0.18)";
      ctx.fillRect(...this.pressed);
    }
  }

  // ---------- input ----------

  private flash(r: Rect) {
    this.pressed = r;
    this.pressedT = performance.now();
  }

  tap(x: number, y: number): "exit" | void {
    if (inR(x, y, [244, 0, 12, 12])) {
      if (this.view === "gifs") return void (this.view = "chat");
      this.close();
      return "exit";
    }
    if (inR(x, y, [170, 0, 34, 12]) && !this.naming) {
      this.sound("pc_key_down");
      if (this.view === "gifs") return this.pickUpload();
      this.view = "gifs";
      this.query = "";
      void this.searchGifs();
      return;
    }
    if (inR(x, y, [206, 0, 34, 12]) && !this.naming) {
      this.sound("pc_key_down");
      if (this.view === "gifs") return void (this.view = "chat");
      if (this.attach) {
        this.attach = null;
        return;
      }
      return this.pickUpload();
    }
    if (this.view === "gifs" && inR(x, y, [BOX.x, BOX.y + 16, BOX.w, 74])) {
      const i = Math.floor((x - BOX.x - 4) / 57) + Math.floor((y - BOX.y - 18) / 36) * 4;
      const g = this.gifs[i];
      if (g) {
        this.attach = { kind: "gif", pic: g.pic, w: g.w, h: g.h, url: g.url };
        void loadPicture(g.url, "gif").then((p) => this.attach && (this.attach.pic = p));
        this.view = "chat";
        this.sound("pc_retrieve");
      }
      return;
    }
    const buttons: [Rect, () => void][] = [
      [[2, 2, 14, 14], () => this.scrollBy(1)],
      [[2, 17, 14, 14], () => this.scrollBy(-1)],
      [[2, 38, 14, 13], () => ((this.eraser = false), this.sound("pc_pen"))],
      [[2, 52, 14, 13], () => ((this.eraser = true), this.sound("pc_eraser"))],
      [[2, 71, 14, 14], () => ((this.bigPen = true), this.sound("pc_big_pen"))],
      [[2, 86, 14, 14], () => ((this.bigPen = false), this.sound("pc_small_pen"))],
      [[2, 107, 14, 14], () => this.setMode("normal")],
      [[2, 124, 14, 14], () => this.setMode("accents")],
      [[2, 141, 14, 14], () => this.setMode(this.mode === "hira" ? "kata" : "hira")],
      [[2, 158, 14, 14], () => this.setMode("symbols")],
      [[2, 175, 14, 14], () => this.setMode("emojis")],
      [[225, 104, 31, 30], () => this.send()],
      [[225, 135, 31, 23], () => this.renew()],
      [[225, 159, 31, 24], () => this.clear()],
    ];
    for (const [r, fn] of buttons)
      if (inR(x, y, r)) {
        this.flash(r);
        fn();
        return;
      }
    const normalish = this.mode === "normal" || this.mode === "shift" || this.mode === "caps";
    const rects = normalish ? NORMAL_RECTS : OTHER_RECTS;
    const keys = KEYS[this.mode];
    const k = rects.findIndex((r) => inR(x, y, r));
    if (k >= 0 && keys[k]) {
      this.flash(rects[k]);
      this.key(keys[k]);
    }
  }

  private setMode(m: Mode) {
    this.mode = m;
    this.sound("pc_key_down");
  }

  private key(k: string) {
    this.sound("pc_key_down");
    if (k === "SHIFT") return void (this.mode = this.mode === "shift" ? "normal" : "shift");
    if (k === "CAPS") return void (this.mode = this.mode === "caps" ? "normal" : "caps");
    if (k === "HIRA") return void (this.mode = "hira");
    if (k === "KATA") return void (this.mode = "kata");
    if (this.view === "gifs") {
      if (k === "ENTER") return void this.searchGifs();
      if (k === "BACKSPACE") return void (this.query = [...this.query].slice(0, -1).join(""));
      if (this.query.length < 30) this.query += k;
      if (this.mode === "shift") this.mode = "normal";
      return;
    }
    if (k === "ENTER") {
      if (this.naming) return this.send();
      if (this.line < 4) this.line++;
      else this.sound("pc_error");
      return;
    }
    if (k === "BACKSPACE") {
      if (this.lines[this.line].length) this.lines[this.line] = [...this.lines[this.line]].slice(0, -1).join("");
      else if (this.line > 0) this.line--;
      return;
    }
    this.type(k);
    if (this.mode === "shift") this.mode = "normal"; // shift is one-shot
  }

  private type(ch: string) {
    const ctx = this.ink.getContext("2d")!;
    if (this.naming) {
      if (this.lines[0].length < 10) this.lines[0] += ch;
      else this.sound("pc_error");
      return;
    }
    const room = MAX_W - (this.line === 0 ? this.firstX(this.name) : LINE_X) - (this.attach ? attachBox(this.attach).w + 4 : 0);
    const next = this.lines[this.line] + ch;
    if (textWidth(ctx, next) <= room) this.lines[this.line] = next;
    else if (this.line < 4) {
      // wrap at the last space so words don't get split
      const cut = next.lastIndexOf(" ");
      if (cut > 0 && ch !== " ") {
        this.lines[this.line] = next.slice(0, cut);
        this.line++;
        this.lines[this.line] = next.slice(cut + 1);
      } else {
        this.line++;
        this.lines[this.line] = ch === " " ? "" : ch;
      }
    } else this.sound("pc_error");
  }

  // typing on a real keyboard works too
  keyboard(e: KeyboardEvent) {
    if (e.key === "Enter") {
      if (this.view === "gifs") return void this.searchGifs();
      return void (e.shiftKey ? this.key("ENTER") : this.send());
    }
    if (e.key === "Backspace") return void this.key("BACKSPACE");
    if (e.key.length === 1) {
      this.sound("pc_key_down");
      if (this.view === "gifs") {
        if (this.query.length < 30) this.query += e.key;
      } else this.type(e.key);
    }
  }

  private scrollBy(d: number) {
    const s = Math.max(0, Math.min(this.log.length - 1, this.scroll + d));
    this.sound(s === this.scroll ? "pc_error" : "pc_scroll");
    this.scroll = s;
  }

  private empty() {
    if (this.attach) return false;
    if (this.lines.some((l) => l)) return false;
    const d = this.ink.getContext("2d")!.getImageData(0, 0, BOX.w, BOX.h).data;
    for (let i = 3; i < d.length; i += 4) if (d[i]) return false;
    return true;
  }

  private resetBox() {
    this.ink.getContext("2d")!.clearRect(0, 0, BOX.w, BOX.h);
    this.lines = ["", "", "", "", ""];
    this.line = 0;
    this.attach = null;
  }

  private clear() {
    if (this.empty()) return this.sound("pc_error");
    this.resetBox();
    this.sound("pc_clear");
  }

  // the copy button: brings your last message back into the box
  private renew() {
    if (!this.lastSent) return this.sound("pc_error");
    const ctx = this.ink.getContext("2d")!;
    ctx.clearRect(0, 0, BOX.w, BOX.h);
    ctx.drawImage(this.lastSent.ink, 0, 0);
    this.lines = [...this.lastSent.lines];
    this.attach = this.lastSent.attach ?? null;
    let l = 0;
    this.lines.forEach((s, i) => s && (l = i));
    this.line = l;
    this.sound("pc_retrieve");
  }

  send() {
    if (this.view === "gifs") return void this.searchGifs();
    if (this.naming) {
      const n = this.lines[0].trim();
      if (!n) return this.sound("pc_error");
      this.name = n;
      try {
        localStorage.setItem(NAME_KEY, n);
      } catch {}
      this.naming = false;
      const keep = this.attach;
      this.resetBox();
      this.attach = keep;
      this.sound("pc_send");
      return;
    }
    if (this.empty()) return this.sound("pc_error");
    const ink = document.createElement("canvas");
    ink.width = BOX.w;
    ink.height = BOX.h;
    ink.getContext("2d")!.drawImage(this.ink, 0, 0);
    const box = this.composeBox(this.name, this.ink, this.lines);
    const attach = this.attach ?? undefined;
    this.lastSent = { ink, lines: [...this.lines], attach };
    const local: Msg = { name: this.name, pic: box, attach };
    this.log.push(local);
    this.scroll = 0;
    this.resetBox();
    this.sound("pc_send");
    // share it
    const payload = {
      name: this.name,
      png: box.toDataURL("image/png"),
      attach: attach
        ? attach.url && attach.kind === "gif" && !attach.data
          ? { kind: "gif", url: attach.url, w: attach.w, h: attach.h }
          : { kind: attach.kind === "gif" ? "upload" : "photo", data: attach.data, w: attach.w, h: attach.h }
        : undefined,
    };
    void fetch("/api/guestbook", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) })
      .then((r) => r.json())
      .then((j) => {
        if (j.message) local.id = j.message.id;
        else this.say("couldn't share that one, it's only on your screen");
      })
      .catch(() => this.say("offline: only on your screen for now"));
  }

  stroke(x: number, y: number, phase: "down" | "move" | "up") {
    if (this.view === "gifs" || this.naming) return;
    const lx = x - BOX.x;
    const ly = y - BOX.y;
    if (lx < 0 || ly < 0 || lx > BOX.w || ly > BOX.h) {
      this.last = null;
      return;
    }
    const ctx = this.ink.getContext("2d")!;
    ctx.globalCompositeOperation = this.eraser ? "destination-out" : "source-over";
    ctx.strokeStyle = ctx.fillStyle = "#1d1d22";
    ctx.lineWidth = this.eraser ? (this.bigPen ? 8 : 4) : this.bigPen ? 2 : 1;
    ctx.lineCap = "round";
    if (phase === "down") this.sound("pc_pen");
    const s = Math.ceil(ctx.lineWidth);
    if (phase === "down" || !this.last) ctx.fillRect(Math.round(lx - s / 2), Math.round(ly - s / 2), s, s);
    else {
      ctx.beginPath();
      ctx.moveTo(this.last[0], this.last[1]);
      ctx.lineTo(lx, ly);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = "source-over";
    this.last = phase === "up" ? null : [lx, ly];
  }
}
