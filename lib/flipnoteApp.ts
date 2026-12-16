// Flipnote Studio, as my build log. Title screen, then View (my flipbooks, the frog hops while
// they're "loading") or Create (draw on the paper). Mock-up: the real flipbooks of my builds go in later.

import type { SoundName } from "./sound";
import { sprites } from "./sprites";

const W = 256;
const H = 192;

// frog frames on the Frog sheet [x, y, w, h]
const HOP = [
  [2, 16, 16, 16],
  [19, 16, 19, 16],
  [39, 14, 17, 18],
  [57, 20, 21, 12],
  [79, 21, 21, 11],
];
const DANCE = [
  [2, 46, 15, 29],
  [18, 46, 13, 29],
  [32, 46, 11, 29],
  [44, 46, 14, 29],
  [59, 46, 15, 29],
  [75, 46, 14, 29],
  [90, 46, 11, 29],
  [102, 46, 13, 29],
];

const LOGS = ["soldering board 1", "wiring the back hub", "daisuki visuals", "the dsi site"];

type View = "title" | "view" | "create";

export class FlipnoteApp {
  view: View = "title";
  t = 0;
  private ink = document.createElement("canvas");
  private last: [number, number] | null = null;
  private log = 0;

  constructor(private sound: (s: SoundName) => void) {
    this.ink.width = W;
    this.ink.height = H;
  }

  open() {
    this.view = "title";
    this.t = 0;
  }

  get drawing() {
    return this.view === "create";
  }

  update(dt: number) {
    this.t += dt;
  }

  private frog(ctx: CanvasRenderingContext2D, f: number[], x: number, y: number, scale = 2) {
    const s = sprites.flipFrog;
    if (!s) return;
    ctx.drawImage(s, f[0], f[1], f[2], f[3], x, y - f[3] * scale, f[2] * scale, f[3] * scale);
  }

  private bg(ctx: CanvasRenderingContext2D, name: "flipTitle" | "flipPaper" | "flipView" | "flipEdit") {
    const s = sprites[name];
    if (s) ctx.drawImage(s, 0, 0);
    else {
      ctx.fillStyle = name === "flipPaper" ? "#ffffff" : "#ff6600";
      ctx.fillRect(0, 0, W, H);
    }
  }

  private orangeButton(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
    ctx.fillStyle = "#c94f00";
    ctx.fillRect(x + 2, y + 3, w, h);
    ctx.fillStyle = "#ff6600";
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = "#ff8a3d";
    ctx.fillRect(x, y, w, 3);
  }

  drawTop(ctx: CanvasRenderingContext2D, text: (s: string, x: number, y: number, c: string, a?: "left" | "center" | "right", size?: "large" | "small") => void) {
    if (this.view === "title") return this.bg(ctx, "flipTitle");
    if (this.view === "create") {
      this.bg(ctx, "flipEdit");
      text("draw on the touch screen", 250, 150, "#ffffff", "right", "small");
      text("Clear   Back", 250, 166, "#ffd9bf", "right", "small");
      return;
    }
    // view: a flipbook playing on the paper
    this.bg(ctx, "flipPaper");
    text(LOGS[this.log], 128, 8, "#c94f00", "center");
    const f = DANCE[Math.floor(this.t * 8) % DANCE.length];
    this.frog(ctx, f, 128 - f[2] * 2, 150, 4);
    text("my build logs go here as flipnotes", 128, 160, "#8a8f99", "center", "small");
  }

  drawBottom(ctx: CanvasRenderingContext2D, text: (s: string, x: number, y: number, c: string, a?: "left" | "center" | "right", size?: "large" | "small") => void) {
    if (this.view === "create") {
      this.bg(ctx, "flipPaper");
      ctx.drawImage(this.ink, 0, 0);
      ctx.fillStyle = "rgba(255,102,0,0.92)";
      ctx.fillRect(0, 172, W, 20);
      text("Clear", 40, 174, "#ffffff", "center", "small");
      text("Back", 216, 174, "#ffffff", "center", "small");
      return;
    }
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);
    if (sprites.flipPaper) ctx.drawImage(sprites.flipPaper, 0, 0);
    if (this.view === "title") {
      this.orangeButton(ctx, 20, 22, 216, 52);
      text("View Flipnote", 128, 39, "#ffffff", "center");
      this.orangeButton(ctx, 20, 92, 216, 52);
      text("Create Flipnote", 128, 109, "#ffffff", "center");
      // the frog guide hops along the bottom
      const hop = HOP[Math.floor(this.t * 10) % HOP.length];
      const x = ((this.t * 40) % (W + 40)) - 40;
      this.frog(ctx, hop, x, 188, 2);
      // a visible way out (tapping anywhere along the bottom also goes back)
      this.orangeButton(ctx, 176, 156, 70, 26);
      text("Back", 211, 161, "#ffffff", "center", "small");
      return;
    }
    // view: pick a log
    LOGS.forEach((l, i) => {
      this.orangeButton(ctx, 16, 10 + i * 38, 224, 30);
      text(l, 128, 17 + i * 38, i === this.log ? "#fff2d6" : "#ffffff", "center", "small");
    });
    this.orangeButton(ctx, 88, 160, 80, 24);
    text("Back", 128, 164, "#ffffff", "center", "small");
  }

  // returns "exit" to leave the app
  tap(x: number, y: number): "exit" | void {
    if (this.view === "title") {
      if (y > 20 && y < 76) this.go("view");
      else if (y > 90 && y < 146) this.go("create");
      else if (y > 160) return "exit";
      return;
    }
    if (this.view === "view") {
      if (y > 160) return this.go("title");
      const i = Math.floor((y - 10) / 38);
      if (i >= 0 && i < LOGS.length) {
        this.log = i;
        this.sound("move");
      }
      return;
    }
    if (y > 170) {
      if (x < 90) this.ink.getContext("2d")!.clearRect(0, 0, W, H);
      else if (x > 170) this.go("title");
    }
  }

  private go(v: View) {
    this.view = v;
    this.sound(v === "title" ? "back" : "decide");
  }

  back(): boolean {
    if (this.view === "title") return false;
    this.go("title");
    return true;
  }

  stroke(x: number, y: number, phase: "down" | "move" | "up") {
    if (this.view !== "create" || y > 170) {
      this.last = null;
      return;
    }
    const ctx = this.ink.getContext("2d")!;
    ctx.strokeStyle = ctx.fillStyle = "#1d1d22";
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    if (phase === "down" || !this.last) ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2);
    else {
      ctx.beginPath();
      ctx.moveTo(this.last[0], this.last[1]);
      ctx.lineTo(x, y);
      ctx.stroke();
    }
    this.last = phase === "up" ? null : [x, y];
  }
}
