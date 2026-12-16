// The Camera app: a working photobooth in the DSi Camera's style.
// Top screen = what the camera sees (or the photo you took). Bottom screen = controls, then the
// photo itself, which you can draw on and stamp. Nothing is uploaded: the photo is saved to your device.

import type { SoundName } from "./sound";

const W = 256;
const H = 192;
const CELL = 256;
const GAP = 8;

type Mode = "shoot" | "edit";

function loadImg(src: string) {
  const img = new Image();
  img.src = src;
  return img;
}

// DSi photos are 15-bit colour: 5 bits per channel
function to15bit(ctx: CanvasRenderingContext2D) {
  const d = ctx.getImageData(0, 0, W, H);
  for (let i = 0; i < d.data.length; i += 4) {
    d.data[i] &= 0xf8;
    d.data[i + 1] &= 0xf8;
    d.data[i + 2] &= 0xf8;
  }
  ctx.putImageData(d, 0, 0);
}

const PENS = ["#f0388c", "#1d1d22", "#ffffff", "#2a7fd4"];

export class CameraApp {
  mode: Mode = "shoot";
  frame = -1; // -1 = no frame, 0..9 = frames sheet
  graffiti = -1; // -1 = none, 0..4
  pen = 0;
  status = "";
  private video: HTMLVideoElement | null = null;
  private stream: MediaStream | null = null;
  private frames = loadImg("/camera/frames.png");
  private graffitiSheet = loadImg("/camera/graffiti.png");
  private live = document.createElement("canvas");
  private photo = document.createElement("canvas");
  private ink = document.createElement("canvas");
  private last: [number, number] | null = null;
  constructor(private sound: (s: SoundName) => void) {
    for (const c of [this.live, this.photo, this.ink]) {
      c.width = W;
      c.height = H;
    }
  }

  async open() {
    this.mode = "shoot";
    this.status = "Allow the camera to take a photo.";
    if (this.stream) return;
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: "user" }, audio: false });
      const v = document.createElement("video");
      v.muted = true;
      v.playsInline = true;
      v.srcObject = this.stream;
      await v.play();
      this.video = v;
      this.status = "";
    } catch {
      this.status = "No camera. You can still try frames.";
    }
  }

  close() {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video = null;
  }

  get drawing() {
    return this.mode === "edit";
  }

  private drawCell(ctx: CanvasRenderingContext2D, sheet: HTMLImageElement, cols: number, i: number, x: number, y: number, w: number, h: number) {
    if (!sheet.complete || i < 0) return;
    const cx = GAP + (i % cols) * (CELL + GAP);
    const cy = GAP + Math.floor(i / cols) * (192 + GAP);
    ctx.drawImage(sheet, cx, cy, CELL, 192, x, y, w, h);
  }

  private compose(ctx: CanvasRenderingContext2D, src: CanvasImageSource, withInk: boolean) {
    ctx.drawImage(src, 0, 0, W, H);
    this.drawCell(ctx, this.frames, 5, this.frame, 0, 0, W, H);
    this.drawCell(ctx, this.graffitiSheet, 5, this.graffiti, 0, 0, W, H);
    if (withInk) ctx.drawImage(this.ink, 0, 0);
  }

  private grabLive() {
    const ctx = this.live.getContext("2d")!;
    const v = this.video;
    if (v && v.videoWidth) {
      // cover-crop to 4:3 and mirror like the DSi's inner camera
      const s = Math.max(W / v.videoWidth, H / v.videoHeight);
      const w = v.videoWidth * s;
      const h = v.videoHeight * s;
      ctx.save();
      ctx.translate(W, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(v, (W - w) / 2, (H - h) / 2, w, h);
      ctx.restore();
      to15bit(ctx);
    } else {
      ctx.fillStyle = "#1b1c20";
      ctx.fillRect(0, 0, W, H);
    }
  }

  drawTop(ctx: CanvasRenderingContext2D, text: (s: string, x: number, y: number, c: string, a?: "left" | "center" | "right", size?: "large" | "small") => void) {
    if (this.mode === "shoot") {
      this.grabLive();
      this.compose(ctx, this.live, false);
      if (this.status) {
        ctx.fillStyle = "rgba(0,0,0,0.55)";
        ctx.fillRect(0, 82, W, 28);
        text(this.status, 128, 88, "#ffffff", "center", "small");
      }
    } else {
      this.compose(ctx, this.photo, true);
      if (this.toastMsg && performance.now() - this.toastT < 2500) {
        ctx.fillStyle = "rgba(0,0,0,0.6)";
        ctx.fillRect(0, 82, W, 28);
        text(this.toastMsg, 128, 88, "#ffffff", "center", "small");
      }
    }
  }

  drawBottom(ctx: CanvasRenderingContext2D, text: (s: string, x: number, y: number, c: string, a?: "left" | "center" | "right", size?: "large" | "small") => void, button: (x: number, y: number, w: number, h: number, label: string, on?: boolean) => void) {
    ctx.fillStyle = "#e9ebef";
    ctx.fillRect(0, 0, W, H);
    if (this.mode === "shoot") {
      text("Frames", 8, 2, "#5a5f68", "left", "small");
      // 11 tiles: none + 10 frames, 2 rows
      for (let i = -1; i < 10; i++) {
        const k = i + 1;
        const x = 6 + (k % 6) * 41;
        const y = 18 + Math.floor(k / 6) * 34;
        ctx.fillStyle = this.frame === i ? "#f0388c" : "#b9bdc6";
        ctx.fillRect(x - 2, y - 2, 40, 32);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(x, y, 36, 27);
        if (i >= 0) this.drawCell(ctx, this.frames, 5, i, x, y, 36, 27);
        else text("none", x + 18, y + 6, "#8a8f99", "center", "small");
      }
      // shutter
      ctx.fillStyle = "#c9ced6";
      ctx.beginPath();
      ctx.arc(128, 128, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#f0388c";
      ctx.beginPath();
      ctx.arc(128, 128, 19, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(118, 122, 20, 13);
      ctx.fillRect(123, 119, 10, 4);
      ctx.fillStyle = "#f0388c";
      ctx.beginPath();
      ctx.arc(128, 128, 4, 0, Math.PI * 2);
      ctx.fill();
      text("Tap the button or press A", 128, 156, "#5a5f68", "center", "small");
      button(4, 170, 60, 19, "Back");
      return;
    }
    // edit: the photo on the touch screen, with a tool strip
    this.compose(ctx, this.photo, true);
    ctx.fillStyle = "rgba(233,235,239,0.94)";
    ctx.fillRect(0, 166, W, 26);
    PENS.forEach((c, i) => {
      ctx.fillStyle = this.pen === i ? "#1d1d22" : "#9aa0aa";
      ctx.fillRect(4 + i * 20, 169, 18, 18);
      ctx.fillStyle = c;
      ctx.fillRect(6 + i * 20, 171, 14, 14);
    });
    button(84, 169, 36, 19, "Stamp", this.graffiti >= 0);
    button(122, 169, 32, 19, "Clear");
    button(156, 169, 30, 19, "Save");
    button(188, 169, 32, 19, "Chat", true);
    button(222, 169, 32, 19, "Back");
  }

  // the finished photo (frame, stamps, doodles) to post in PictoChat
  finished() {
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    this.compose(c.getContext("2d")!, this.photo, true);
    return c;
  }

  // returns true if handled; "exit" to leave the app; "chat" to post the photo in PictoChat
  tap(x: number, y: number): boolean | "exit" | "chat" {
    if (this.mode === "shoot") {
      if (y > 168 && x < 66) return "exit";
      if (y < 86) {
        const k = Math.floor((x - 4) / 41) + Math.floor((y - 16) / 34) * 6;
        if (k >= 0 && k <= 10) {
          this.frame = k - 1;
          this.sound("frameSet");
        }
        return true;
      }
      if (Math.hypot(x - 128, y - 128) < 26) return this.shoot();
      return true;
    }
    if (y > 166) {
      if (x < 82) this.pen = Math.min(3, Math.max(0, Math.floor((x - 4) / 20)));
      else if (x < 121) {
        this.graffiti = this.graffiti >= 4 ? -1 : this.graffiti + 1;
        this.sound("stamp");
      } else if (x < 155) this.ink.getContext("2d")!.clearRect(0, 0, W, H);
      else if (x < 187) this.save();
      else if (x < 221) return "chat";
      else {
        this.mode = "shoot";
        this.ink.getContext("2d")!.clearRect(0, 0, W, H);
      }
      return true;
    }
    return true;
  }

  shoot() {
    this.sound("shutter");
    this.grabLive();
    this.photo.getContext("2d")!.drawImage(this.live, 0, 0);
    this.ink.getContext("2d")!.clearRect(0, 0, W, H);
    this.mode = "edit";
    return true;
  }

  stroke(x: number, y: number, phase: "down" | "move" | "up") {
    if (this.mode !== "edit" || y > 164) {
      this.last = null;
      return;
    }
    const ctx = this.ink.getContext("2d")!;
    ctx.strokeStyle = PENS[this.pen];
    ctx.fillStyle = PENS[this.pen];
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

  save() {
    const out = document.createElement("canvas");
    out.width = W * 2;
    out.height = H * 2;
    const ctx = out.getContext("2d")!;
    ctx.imageSmoothingEnabled = false;
    const tmp = document.createElement("canvas");
    tmp.width = W;
    tmp.height = H;
    const t = tmp.getContext("2d")!;
    this.compose(t, this.photo, true);
    t.font = "9px sans-serif";
    t.fillStyle = "rgba(255,255,255,0.8)";
    t.textAlign = "right";
    t.fillText("anushaisawesome", W - 4, H - 4);
    ctx.drawImage(tmp, 0, 0, W * 2, H * 2);
    // built synchronously so the share sheet still counts as part of the tap
    const bin = atob(out.toDataURL("image/png").split(",")[1]);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const file = new File([bytes], `dsi-photo-${Date.now()}.png`, { type: "image/png" });
    // phones: the share sheet ("Save Image" puts it in the camera roll). A plain download on iOS only
    // reaches the Files app, and in-app browsers (Instagram, WhatsApp) drop it entirely.
    const phone = window.matchMedia("(pointer: coarse)").matches;
    if (phone && navigator.canShare?.({ files: [file] })) {
      navigator
        .share({ files: [file] })
        .then(() => this.toast("saved"))
        .catch((e: Error) => {
          if (e.name !== "AbortError") this.download(file);
        });
    } else this.download(file);
    this.sound("save");
  }

  private download(file: File) {
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    const iOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
    this.toast(iOS ? "saved to Files > Downloads" : "saved to Downloads");
  }

  private toastMsg = "";
  private toastT = 0;
  private toast(msg: string) {
    this.toastMsg = msg;
    this.toastT = performance.now();
  }
}
