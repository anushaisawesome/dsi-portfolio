// PictoChat, as my guestbook. Draw on the bottom screen, press SEND, and your message joins the log
// on the top screen. Mock-up: messages stay on this device for now; the shared guestbook comes later.

import type { SoundName } from "./sound";

const W = 256;
const H = 192;
// drawing area inside drawui.png
const BOX = { x: 23, y: 13, w: 228, h: 84 };

function img(src: string) {
  const i = new Image();
  i.src = src;
  return i;
}

type Msg = { name: string; pic?: HTMLCanvasElement; text?: string };

export class PictoChatApp {
  private ui = img("/pictochat/drawui.png");
  private grid = img("/pictochat/intro_bg.png");
  private tag = img("/pictochat/box_bg1.png");
  private ink = document.createElement("canvas");
  private last: [number, number] | null = null;
  private eraser = false;
  private log: Msg[] = [
    { name: "anusha", text: "hi! this is my guestbook." },
    { name: "anusha", text: "draw and press SEND :)" },
  ];

  constructor(private sound: (s: SoundName) => void) {
    this.ink.width = BOX.w;
    this.ink.height = BOX.h;
  }

  open() {
    this.sound("pc_start_app");
  }

  drawTop(ctx: CanvasRenderingContext2D, text: (s: string, x: number, y: number, c: string, a?: "left" | "center" | "right", size?: "large" | "small") => void) {
    ctx.fillStyle = "#f4f4f4";
    ctx.fillRect(0, 0, W, H);
    if (this.grid.complete) ctx.drawImage(this.grid, 0, 0, W, H, 0, 0, W, H);
    // newest message at the bottom, like the real log
    let y = H - 4;
    for (let i = this.log.length - 1; i >= 0 && y > 0; i--) {
      const m = this.log[i];
      const h = m.pic ? 66 : 26;
      y -= h + 4;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(11, y, 234, h);
      ctx.strokeStyle = "#6b7280";
      ctx.strokeRect(11.5, y + 0.5, 233, h - 1);
      if (this.tag.complete) ctx.drawImage(this.tag, 0, 0, 60, 12, 11, y, 60, 12);
      else {
        ctx.fillStyle = "#d8dde6";
        ctx.fillRect(11, y, 60, 12);
      }
      text(m.name, 14, y - 2, "#1f4f9a", "left", "small");
      if (m.pic) ctx.drawImage(m.pic, 0, 0, BOX.w, BOX.h, 76, y + 2, 166, h - 4);
      if (m.text) text(m.text, 76, y + 5, "#1d1d22", "left", "small");
    }
  }

  drawBottom(ctx: CanvasRenderingContext2D) {
    ctx.fillStyle = "#eeeeee";
    ctx.fillRect(0, 0, W, H);
    if (this.ui.complete) ctx.drawImage(this.ui, 0, 0);
    ctx.drawImage(this.ink, BOX.x, BOX.y);
  }

  // returns "exit" when the close button is pressed
  tap(x: number, y: number): "exit" | void {
    if (x > 240 && y < 12) return "exit"; // the X in the corner
    if (x > 226 && y > 100 && y < 140) return this.send();
    if (x > 226 && y > 158) {
      this.ink.getContext("2d")!.clearRect(0, 0, BOX.w, BOX.h);
      this.sound("pc_clear");
    }
    if (x < 20 && y > 36 && y < 50) this.eraser = false; // pen
    if (x < 20 && y > 50 && y < 64) this.eraser = true; // eraser
  }

  stroke(x: number, y: number, phase: "down" | "move" | "up") {
    const lx = x - BOX.x;
    const ly = y - BOX.y;
    if (lx < 0 || ly < 0 || lx > BOX.w || ly > BOX.h) {
      this.last = null;
      return;
    }
    const ctx = this.ink.getContext("2d")!;
    ctx.globalCompositeOperation = this.eraser ? "destination-out" : "source-over";
    ctx.strokeStyle = ctx.fillStyle = "#1d1d22";
    ctx.lineWidth = this.eraser ? 6 : 1.5;
    ctx.lineCap = "round";
    if (phase === "down") this.sound("pc_pen");
    if (phase === "down" || !this.last) ctx.fillRect(Math.round(lx), Math.round(ly), 1, 1);
    else {
      ctx.beginPath();
      ctx.moveTo(this.last[0], this.last[1]);
      ctx.lineTo(lx, ly);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = "source-over";
    this.last = phase === "up" ? null : [lx, ly];
  }

  send() {
    const pic = document.createElement("canvas");
    pic.width = BOX.w;
    pic.height = BOX.h;
    pic.getContext("2d")!.drawImage(this.ink, 0, 0);
    this.log.push({ name: "you", pic });
    this.ink.getContext("2d")!.clearRect(0, 0, BOX.w, BOX.h);
    this.sound("pc_send");
  }
}
