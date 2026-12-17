// DSi Sound, as my music player. "my visuals" plays my EMG visuals on the top screen; "on repeat" and search
// play full songs (the LinerNotes ladder: SoundCloud -> YouTube -> 30 s Deezer preview) with a live
// visualiser that listens to the audio.
import type Hls from "hls.js";

import { MUTED, type SoundName } from "./sound";
import { drawLiveViz } from "./liveViz";

const W = 256;
const H = 192;
const ROW = 32;

type Size = "large" | "small";
export type Txt = {
  text: (ctx: CanvasRenderingContext2D, s: string, x: number, y: number, c: string, a?: "left" | "center" | "right", size?: Size) => void;
  width: (s: string, size?: Size) => number;
};

type Track = {
  title: string;
  artist: string;
  clip?: string; // my visuals for this song
  clipHasAudio?: boolean; // the clip carries the song itself (synced)
  behind?: string; // what plays behind the DS instead of the clip (e.g. my arm doing it, synced)
  master?: string; // the full-quality file on R2 (from the ProRes take)
  note?: string;
  preview?: string;
  cover?: string;
  duration?: number; // seconds, from Deezer: matches the right upload of the song
  source?: "soundcloud" | "youtube" | "preview"; // where the audio ended up coming from
};

// edit these: my visuals first, then what I'm listening to
const VISUALS: Track[] = [
  { title: "Armageddon / Seventh heaven", artist: "MGNA Crrrta", clip: "/anulog/armageddon.mp4", master: "armageddon.mp4", clipHasAudio: true, note: "my visuals" },
  { title: "fire music daisuki", artist: "kimj", clip: "/anulog/daisuki.mp4", master: "daisuki.mp4", note: "my visuals" },
  { title: "SSKY", artist: "ISOxo", clip: "/anulog/ssky-bg-prores.mp4", master: "ssky.mp4", note: "my visuals" },
];
const ON_REPEAT: Track[] = [
  { title: "Anthems", artist: "Charli XCX" },
  { title: "Five More Hours", artist: "Deorro, Chris Brown" },
  { title: "destroy me", artist: "2hollis" },
  { title: "With Me", artist: "Paris Prestige" },
];

type Tab = "picks" | "search";

// R2 public URL (set in Vercel as NEXT_PUBLIC_MEDIA_BASE). Masters go to big screens on decent connections.
const MEDIA = process.env.NEXT_PUBLIC_MEDIA_BASE;
function clipSrc(t: Track) {
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  const big = Math.max(window.screen.width, window.screen.height) >= 1000 && !window.matchMedia("(pointer: coarse)").matches;
  return MEDIA && t.master && big && !conn?.saveData ? `${MEDIA}/${t.master}` : t.clip!;
}

const covers = new Map<string, HTMLImageElement>();
function cover(url: string) {
  let i = covers.get(url);
  if (!i) {
    i = new Image();
    i.crossOrigin = "anonymous";
    i.src = url;
    covers.set(url, i);
  }
  return i;
}

const fullQuery = (t: Track) => new URLSearchParams({ track: t.title, artist: t.artist, duration: String(t.duration ?? "") });

// wakes both server functions (lookup + stream) so their one-off setup overlaps with everything else
let warmedAt = 0;
function warm() {
  if (Date.now() - warmedAt < 60_000) return;
  warmedAt = Date.now();
  void fetch("/api/music/full?warm=1").catch(() => {});
  void fetch("/api/youtube-stream?warm=1").catch(() => {});
}

const fmt = (s: number) => (isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "0:00");

export class SoundApp {
  private tab: Tab = "picks";
  private scroll = 0;
  private sel = 0;
  private playing: Track | null = null;
  private loading = false;
  private status = "";
  private query = "";
  private results: Track[] = [];
  private searching = false;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private freq = new Uint8Array(512);
  private wave = new Uint8Array(1024);
  private video = document.createElement("video");
  private audio = new Audio();
  private input: HTMLInputElement | null = null;
  private hls: Hls | null = null;
  private download: AbortController | null = null;
  private blobUrl: string | null = null;
  private progress = 0; // full-song download, 0..1

  constructor(
    private sound: (s: SoundName) => void,
    private music: (name: string | null) => void,
    private txt: Txt,
  ) {
    this.video.crossOrigin = this.audio.crossOrigin = "anonymous";
    this.video.playsInline = true;
    this.video.preload = this.audio.preload = "auto";
    this.audio.onended = () => this.next(1);
    this.audio.addEventListener("playing", () => this.onPlaying());
    // test mode (?mute=1): let automated tests read the player's state
    if (MUTED) (window as unknown as { __sound: SoundApp }).__sound = this;
    this.video.onended = () => this.next(1);
  }

  private get list(): Track[] {
    return this.tab === "picks" ? [...VISUALS, ...ON_REPEAT] : this.results;
  }

  open() {
    this.status = "";
    // get the slow first-time server setup going now, before anyone picks a song
    warm();
    // and look up my picks in the background, so tapping one starts straight away
    void (async () => {
      for (const t of [...VISUALS, ...ON_REPEAT]) if (!t.clipHasAudio) await this.details(t).catch(() => {});
      // and have the server extract them into memory, so tapping one starts almost at once
      for (const t of ON_REPEAT)
        void fetch(`/api/music/full?${fullQuery(t)}`)
          .then((r) => r.json())
          .then((f) => (f.source === "youtube" ? fetch(`${f.url}&prime=1`) : null))
          .catch(() => {});
    })();
  }

  close() {
    this.stop();
    this.input?.blur();
  }

  // ---------- audio ----------

  private graph() {
    if (this.audioCtx) return;
    const ctx = new AudioContext();
    const an = ctx.createAnalyser();
    an.fftSize = 1024;
    an.smoothingTimeConstant = 0.78;
    for (const el of [this.video, this.audio]) ctx.createMediaElementSource(el).connect(an);
    // ?mute=1 (testing): the analyser still hears it, the speakers don't
    const out = ctx.createGain();
    out.gain.value = MUTED ? 0 : 1;
    an.connect(out);
    out.connect(ctx.destination);
    this.audioCtx = ctx;
    this.analyser = an;
  }

  // title/artist -> Deezer details (preview, length, cover)
  private async details(t: Track) {
    if (t.preview && t.duration) return;
    const r = await fetch(`/api/music?q=${encodeURIComponent(`${t.title} ${t.artist.split(",")[0]}`)}`).then((r) => r.json());
    const want = t.artist.split(",")[0].trim().toLowerCase();
    const tracks = (r.tracks ?? []) as Track[];
    const hit = tracks.find((x) => x.artist.toLowerCase().includes(want) && x.title.toLowerCase().includes(t.title.toLowerCase())) ??
      tracks.find((x) => x.artist.toLowerCase().includes(want)) ??
      tracks[0];
    if (!hit) return;
    t.preview ??= hit.preview;
    t.duration ??= hit.duration;
    t.cover ??= hit.cover;
  }

  // starts a source and waits until sound is actually coming out (or it fails / stalls)
  private async tryStart(url: string, protocol: "hls" | "progressive", t: Track, wait = 15000) {
    this.hls?.destroy();
    this.hls = null;
    if (protocol === "hls" && !this.audio.canPlayType("application/vnd.apple.mpegurl")) {
      const { default: HlsJs } = await import("hls.js");
      this.hls = new HlsJs();
      this.hls.loadSource(url);
      this.hls.attachMedia(this.audio);
    } else this.audio.src = url;
    const a = this.audio;
    const ok = await new Promise<boolean>((resolve) => {
      const done = (v: boolean) => {
        clearTimeout(timer);
        a.removeEventListener("playing", yes);
        a.removeEventListener("error", no);
        resolve(v);
      };
      const yes = () => done(true);
      const no = () => done(false);
      const timer = setTimeout(() => done(false), wait);
      a.addEventListener("playing", yes);
      a.addEventListener("error", no);
      a.play().catch(no);
    });
    return ok && this.playing === t;
  }

  // YouTube audio: one request for the whole song (streaming it in pieces made the browser ask for other
  // parts of the file, and each of those meant re-extracting from YouTube). Where the browser supports it
  // (MediaSource), playback starts as soon as the first chunk is in; otherwise it plays once downloaded.
  private async downloadFull(url: string, t: Track): Promise<string | null> {
    const ctrl = new AbortController();
    this.download = ctrl;
    let stall = setTimeout(() => ctrl.abort(), 25000); // nothing at all for 25 s: give up
    try {
      const r = await fetch(url, { signal: ctrl.signal });
      if (!r.ok || !r.body) return null;
      const total = Number(r.headers.get("content-length")) || 0;
      const type = (r.headers.get("content-type") || "audio/mp4").split(";")[0];
      const mse = `${type}; codecs="${type === "audio/webm" ? "opus" : "mp4a.40.2"}"`;
      const reader = r.body.getReader();
      const next = async () => {
        const res = await reader.read();
        if (!res.done) {
          clearTimeout(stall);
          stall = setTimeout(() => ctrl.abort(), 12000); // stalled mid-song
        }
        return res;
      };

      if (typeof MediaSource !== "undefined" && MediaSource.isTypeSupported(mse)) {
        const ms = new MediaSource();
        const src = URL.createObjectURL(ms);
        this.audio.src = src;
        await new Promise((res) => ms.addEventListener("sourceopen", res, { once: true }));
        const sb = ms.addSourceBuffer(mse);
        const append = (b: Uint8Array<ArrayBuffer>) =>
          new Promise<void>((res, rej) => {
            sb.addEventListener("updateend", () => res(), { once: true });
            sb.addEventListener("error", () => rej(new Error("append")), { once: true });
            sb.appendBuffer(b);
          });
        let got = 0;
        let started = false;
        for (;;) {
          const { done, value } = await next();
          if (done) break;
          if (this.playing !== t) {
            ctrl.abort();
            return null;
          }
          await append(value as Uint8Array<ArrayBuffer>);
          got += value.length;
          this.progress = total ? got / total : 0;
          // start once a little is buffered; the rest keeps arriving while it plays
          if (!started && got > 160_000) {
            started = true;
            void this.audio.play().catch(() => {});
          }
        }
        if (ms.readyState === "open") ms.endOfStream();
        return src;
      }

      const parts: Uint8Array<ArrayBuffer>[] = [];
      let got = 0;
      for (;;) {
        const { done, value } = await next();
        if (done) break;
        parts.push(value as Uint8Array<ArrayBuffer>);
        got += value.length;
        if (this.playing !== t) {
          ctrl.abort();
          return null;
        }
        this.progress = total ? got / total : 0;
      }
      return URL.createObjectURL(new Blob(parts, { type }));
    } catch {
      return null;
    } finally {
      clearTimeout(stall);
      this.download = null;
      this.progress = 0;
    }
  }

  // full song if any tier has it, falling back to the preview if it won't start. Links expire, so this runs at play time.
  private async loadAudio(t: Track) {
    await this.details(t).catch(() => {});
    warm(); // cheap if already warm; otherwise the stream gets ready while we look the song up
    const full = await fetch(`/api/music/full?${fullQuery(t)}`)
      .then((r) => r.json())
      .catch(() => ({ source: null }));
    if (this.playing !== t) return false;
    if (full.source === "youtube") {
      const blob = await this.downloadFull(full.url, t);
      if (this.playing !== t) return false;
      if (blob) {
        this.blobUrl = blob;
        if (this.audio.src === blob) {
          // MediaSource: already set up and (usually) already playing
          if (this.audio.paused) await this.audio.play().catch(() => {});
          if (!this.audio.paused) {
            t.source = "youtube";
            return true;
          }
        } else if (await this.tryStart(blob, "progressive", t, 8000)) {
          t.source = "youtube";
          return true;
        }
      }
    } else if (full.source && (await this.tryStart(full.url, full.protocol, t))) {
      t.source = full.source;
      return true;
    }
    if (this.playing !== t || !t.preview) return false;
    t.source = "preview";
    return this.tryStart(t.preview, "progressive", t);
  }

  private async play(t: Track) {
    this.graph();
    void this.audioCtx!.resume();
    this.music(null); // the Sound jingle stops when a song starts
    this.stop(!t.clip);
    this.playing = t;
    this.loading = true;
    this.status = "";
    this.sound("decide");
    try {
      if (t.clip) {
        this.video.src = clipSrc(t);
        this.video.loop = !t.clipHasAudio;
        this.video.muted = false;
        await this.video.play();
        backdrop(t.behind ?? this.video.currentSrc, this.video);
      }
      if (!t.clipHasAudio && !(await this.loadAudio(t)) && this.playing === t) throw new Error("nothing to play");
    } catch {
      if (this.playing === t) this.status = "couldn't play that one";
    }
    if (this.playing === t) this.loading = false;
  }

  // the moment sound starts, it's no longer "loading" (the download may still be finishing)
  private onPlaying = () => {
    if (this.playing && !this.audio.paused) this.loading = false;
  };

  private stop(clearBackdrop = true) {
    this.hls?.destroy();
    this.hls = null;
    this.download?.abort();
    this.download = null;
    if (this.blobUrl) URL.revokeObjectURL(this.blobUrl);
    this.blobUrl = null;
    this.video.pause();
    this.audio.pause();
    this.video.removeAttribute("src");
    this.audio.removeAttribute("src");
    this.video.load();
    this.playing = null;
    if (clearBackdrop) backdrop(null);
  }

  private get master(): HTMLMediaElement {
    return this.playing?.clipHasAudio ? this.video : this.audio;
  }

  private toggle() {
    if (!this.playing) return this.list[this.sel] && void this.play(this.list[this.sel]);
    const m = this.master;
    if (m.paused) {
      void m.play();
      if (this.playing.clip && !this.playing.clipHasAudio) void this.video.play();
    } else {
      m.pause();
      this.video.pause();
    }
    this.sound("select");
  }

  private next(d: number) {
    const l = this.list;
    if (!l.length) return;
    const i = this.playing ? l.indexOf(this.playing) : this.sel;
    this.sel = (Math.max(0, i) + d + l.length) % l.length;
    this.keepVisible();
    void this.play(l[this.sel]);
  }

  // ---------- search ----------

  private focusSearch() {
    if (!this.input) {
      const i = document.createElement("input");
      i.type = "search";
      i.enterKeyHint = "search";
      i.autocomplete = "off";
      // invisible but focusable, so phones bring up their keyboard; 16px stops iOS zooming in
      Object.assign(i.style, { position: "fixed", left: "0", top: "0", width: "1px", height: "1px", opacity: "0", fontSize: "16px" });
      i.addEventListener("input", () => (this.query = i.value.slice(0, 40)));
      i.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          void this.search();
          i.blur();
        }
        if (e.key === "Escape") i.blur();
      });
      document.body.appendChild(i);
      this.input = i;
    }
    this.input.value = this.query;
    this.input.focus();
  }

  private async search() {
    if (!this.query.trim()) return;
    this.searching = true;
    this.results = [];
    this.scroll = this.sel = 0;
    try {
      const r = await fetch(`/api/music?q=${encodeURIComponent(this.query)}`).then((r) => r.json());
      this.results = r.tracks;
      this.status = this.results.length ? "" : "nothing found";
    } catch {
      this.status = "search isn't working right now";
    }
    this.searching = false;
  }

  // ---------- input ----------

  private get listTop() {
    return this.tab === "picks" ? 22 : 46;
  }
  private get rows() {
    return Math.floor((158 - this.listTop) / ROW);
  }
  private keepVisible() {
    if (this.sel < this.scroll) this.scroll = this.sel;
    if (this.sel >= this.scroll + this.rows) this.scroll = this.sel - this.rows + 1;
  }

  tap(x: number, y: number): "exit" | void {
    if (y < 20) {
      const tab: Tab = x < 128 ? "picks" : "search";
      if (tab !== this.tab) {
        this.tab = tab;
        this.scroll = this.sel = 0;
        this.sound("move");
      }
      if (tab === "search") this.focusSearch();
      return;
    }
    if (this.tab === "search" && y < 44) return this.focusSearch();
    if (y >= this.listTop && y < 158) {
      if (x > 236) {
        // the scroll arrows
        const d = y < (this.listTop + 158) / 2 ? -1 : 1;
        this.scroll = Math.max(0, Math.min(Math.max(0, this.list.length - this.rows), this.scroll + d));
        return this.sound("move");
      }
      const i = this.scroll + Math.floor((y - this.listTop) / ROW);
      if (this.list[i]) {
        this.sel = i;
        void this.play(this.list[i]);
      }
      return;
    }
    if (y >= 156 && y < 168 && this.playing) {
      // seek on the progress bar
      const m = this.master;
      if (isFinite(m.duration)) m.currentTime = (x / W) * m.duration;
      return;
    }
    if (y >= 165) {
      if (x < 50) {
        this.close();
        return "exit";
      }
      if (x >= 70 && x < 102) return this.next(-1);
      if (x >= 106 && x < 150) return this.toggle();
      if (x >= 154 && x < 186) return this.next(1);
    }
  }

  // drags: the progress bar seeks, the list scrolls, a swipe right goes back
  private sdrag: { x0: number; y0: number; scroll0: number; seeking: boolean } | null = null;
  stroke(x: number, y: number, phase: "down" | "move" | "up"): boolean | "back" {
    if (phase === "down") {
      const seeking = !!this.playing && y >= 156 && y < 168;
      this.sdrag = { x0: x, y0: y, scroll0: this.scroll, seeking };
      if (seeking) this.seekTo(x);
      return true;
    }
    const d = this.sdrag;
    if (!d) return false;
    if (phase === "move") {
      if (d.seeking) this.seekTo(x);
      else if (y >= this.listTop - 20) {
        const max = Math.max(0, this.list.length - this.rows);
        this.scroll = Math.max(0, Math.min(max, Math.round(d.scroll0 - (y - d.y0) / ROW)));
      }
      return true;
    }
    this.sdrag = null;
    const dx = x - d.x0;
    if (!d.seeking && dx > 50 && Math.abs(y - d.y0) < dx * 0.7) return "back";
    return true;
  }

  private seekTo(x: number) {
    const m = this.master;
    if (isFinite(m.duration) && m.duration > 0) m.currentTime = Math.max(0, Math.min(1, x / W)) * m.duration;
  }

  // d-pad scrolls, A plays, L/R skip, X switches tab
  button(b: string) {
    const l = this.list;
    if (b === "up" || b === "down") {
      this.sel = Math.max(0, Math.min(l.length - 1, this.sel + (b === "up" ? -1 : 1)));
      this.keepVisible();
      this.sound("move");
      return true;
    }
    if (b === "a") {
      if (l[this.sel] && l[this.sel] !== this.playing) void this.play(l[this.sel]);
      else this.toggle();
      return true;
    }
    if (b === "l" || b === "r") {
      this.next(b === "l" ? -1 : 1);
      return true;
    }
    if (b === "x" || b === "y") {
      this.tab = this.tab === "picks" ? "search" : "picks";
      this.scroll = this.sel = 0;
      this.sound("move");
      return true;
    }
    return false;
  }

  // ---------- drawing ----------

  private fit(s: string, maxW: number, size: Size = "large") {
    if (this.txt.width(s, size) <= maxW) return s;
    let t = s;
    while (t.length > 1 && this.txt.width(t + "...", size) > maxW) t = t.slice(0, -1);
    return t + "...";
  }

  private syncT = 0;

  drawTop(ctx: CanvasRenderingContext2D) {
    const T = this.txt;
    const p = this.playing;
    if (p?.clip && performance.now() - this.syncT > 1000) {
      this.syncT = performance.now();
      backdrop(p.behind ?? this.video.currentSrc, this.video);
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    if (p?.clip && this.video.readyState >= 2) {
      // my visuals, cover-cropped to the screen
      const vw = this.video.videoWidth;
      const vh = this.video.videoHeight;
      const s = Math.max(W / vw, H / vh);
      ctx.drawImage(this.video, (W - vw * s) / 2, (H - vh * s) / 2, vw * s, vh * s);
    } else if (p) {
      if (this.analyser) {
        this.analyser.getByteFrequencyData(this.freq);
        this.analyser.getByteTimeDomainData(this.wave);
      }
      drawLiveViz(ctx, this.freq, this.wave, performance.now() / 1000, W, H);
      if (p.cover) {
        const c = cover(p.cover);
        if (c.complete && c.naturalWidth) {
          ctx.drawImage(c, 8, 8, 56, 56);
          ctx.strokeStyle = "rgba(255,255,255,0.6)";
          ctx.strokeRect(8.5, 8.5, 55, 55);
        }
      }
    } else {
      // idle
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = "#0d0b12";
      ctx.fillRect(0, 0, W, H);
      T.text(ctx, "Sound", 128, 58, "#ffffff", "center");
      T.text(ctx, "my visuals play here.", 128, 86, "#c9c3d6", "center", "small");
      T.text(ctx, "search any song and it gets", 128, 102, "#c9c3d6", "center", "small");
      T.text(ctx, "a live visualiser", 128, 116, "#c9c3d6", "center", "small");
      return;
    }
    ctx.imageSmoothingEnabled = false;
    // now playing strip
    ctx.fillStyle = "rgba(10,8,14,0.72)";
    ctx.fillRect(0, H - 34, W, 34);
    T.text(ctx, this.fit(p.title, 240), 8, H - 32, "#ffffff");
    const sub = p.source === "preview" ? `${p.artist} · 30 s preview` : p.artist;
    const loadingText = this.progress > 0 ? `loading the full song... ${Math.round(this.progress * 100)}%` : "loading...";
    T.text(ctx, this.fit(this.loading ? loadingText : this.status || sub, 240, "small"), 8, H - 15, "#f7a8cb", "left", "small");
    if (this.loading && this.progress > 0) {
      ctx.fillStyle = "rgba(255,255,255,0.25)";
      ctx.fillRect(0, H - 3, W, 3);
      ctx.fillStyle = "#f0388c";
      ctx.fillRect(0, H - 3, W * this.progress, 3);
    }
  }

  drawBottom(ctx: CanvasRenderingContext2D) {
    const T = this.txt;
    ctx.fillStyle = "#f4f4f6";
    ctx.fillRect(0, 0, W, H);
    // tabs
    for (const [i, label] of (["my picks", "search"] as const).entries()) {
      const on = (i === 0) === (this.tab === "picks");
      ctx.fillStyle = on ? "#ffffff" : "#e2e3e8";
      ctx.fillRect(i * 128, 0, 128, 20);
      if (on) {
        ctx.fillStyle = "#f0388c";
        ctx.fillRect(i * 128, 18, 128, 2);
      }
      T.text(ctx, label, i * 128 + 64, 3, on ? "#2b2b33" : "#8a8f99", "center");
    }
    if (this.tab === "search") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(6, 24, 244, 18);
      ctx.strokeStyle = document.activeElement === this.input ? "#f0388c" : "#aeb3bd";
      ctx.strokeRect(6.5, 24.5, 243, 17);
      const shown = this.query || (document.activeElement === this.input ? "" : "tap to search any song");
      T.text(ctx, this.fit(shown, 230, "small"), 12, 27, this.query ? "#2b2b33" : "#8a8f99", "left", "small");
      if (document.activeElement === this.input && Math.floor(performance.now() / 400) % 2) {
        ctx.fillStyle = "#2b2b33";
        ctx.fillRect(13 + T.width(this.query, "small"), 27, 1, 12);
      }
      if (this.searching) T.text(ctx, "searching...", 128, 90, "#8a8f99", "center", "small");
      else if (!this.results.length) T.text(ctx, this.status || "type a song, then press enter", 128, 90, "#8a8f99", "center", "small");
    }
    // the list
    const l = this.list;
    for (let r = 0; r < this.rows; r++) {
      const i = this.scroll + r;
      const t = l[i];
      if (!t) break;
      const y = this.listTop + r * ROW;
      const isPlaying = t === this.playing;
      ctx.fillStyle = i === this.sel ? "#ffe3ef" : r % 2 ? "#f4f4f6" : "#ffffff";
      ctx.fillRect(0, y, 236, ROW - 1);
      // thumbnail: my visuals get a pink tile, songs their cover
      if (t.cover && cover(t.cover).complete && cover(t.cover).naturalWidth) ctx.drawImage(cover(t.cover), 4, y + 3, 25, 25);
      else {
        ctx.fillStyle = t.clip ? "#f0388c" : "#c9ccd4";
        ctx.fillRect(4, y + 3, 25, 25);
        if (t.clip) T.text(ctx, "~", 16, y + 7, "#ffffff", "center");
      }
      T.text(ctx, this.fit(t.title, 200), 32, y + 1, "#2b2b33");
      T.text(ctx, this.fit(t.note ? `${t.artist} · ${t.note}` : t.artist, 200, "small"), 32, y + 18, t.note ? "#d02a76" : "#6b7080", "left", "small");
      if (isPlaying) T.text(ctx, this.master.paused ? "II" : ">", 230, y + 8, "#f0388c", "right");
    }
    // scroll arrows
    if (l.length > this.rows) {
      ctx.fillStyle = "#e2e3e8";
      ctx.fillRect(237, this.listTop, 19, 158 - this.listTop);
      T.text(ctx, "^", 246, this.listTop + 6, this.scroll > 0 ? "#2b2b33" : "#b9bdc6", "center");
      T.text(ctx, "v", 246, 138, this.scroll + this.rows < l.length ? "#2b2b33" : "#b9bdc6", "center");
    }
    // progress + controls
    const m = this.master;
    ctx.fillStyle = "#d9dbe1";
    ctx.fillRect(0, 158, W, 5);
    if (this.playing && isFinite(m.duration) && m.duration > 0) {
      const px = (m.currentTime / m.duration) * W;
      ctx.fillStyle = "#f0388c";
      ctx.fillRect(0, 158, px, 5);
      // the knob you can drag
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(Math.round(px) - 3, 156, 7, 9);
      ctx.strokeStyle = "#c41f69";
      ctx.strokeRect(Math.round(px) - 2.5, 156.5, 6, 8);
    }
    ctx.fillStyle = "#e9ebef";
    ctx.fillRect(0, 163, W, 29);
    const btn = (x: number, w: number, label: string, on = false) => {
      ctx.fillStyle = on ? "#f0388c" : "#ffffff";
      ctx.fillRect(x, 167, w, 21);
      ctx.strokeStyle = on ? "#c41f69" : "#aeb3bd";
      ctx.strokeRect(x + 0.5, 167.5, w - 1, 20);
      T.text(ctx, label, x + w / 2, 170, on ? "#ffffff" : "#2b2b33", "center");
    };
    btn(4, 44, "Back");
    btn(70, 32, "|<");
    btn(106, 44, this.playing && !m.paused ? "II" : ">", true);
    btn(154, 32, ">|");
    if (this.playing) T.text(ctx, `${fmt(m.currentTime)}/${fmt(m.duration)}`, 252, 172, "#6b7080", "right", "small");
  }
}

// the visuals behind the DS follow what's playing
// (the same <video> the DS screen draws, so a piece is only ever downloaded and decoded once)
function backdrop(src: string | null, el?: HTMLVideoElement) {
  window.dispatchEvent(new CustomEvent("dsi-backdrop", { detail: { src, el } }));
}
