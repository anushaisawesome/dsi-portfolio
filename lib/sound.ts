// Placeholder sound effects, synthesised with Web Audio.
// Real DSi sounds in public/sounds/<name>.wav replace these automatically (see the README there).

export type SoundName =
  | "boot"
  | "move"
  | "select"
  | "back"
  | "cartOut"
  | "cartIn"
  | "secret"
  | "touch"
  | "scrollEnd"
  | "decide"
  | "startFrame"
  | "cartLock"
  | "cartUnlock"
  | "shutter"
  | "frameSet"
  | "stamp"
  | "save"
  | "pc_send"
  | "pc_receive"
  | "pc_clear"
  | "pc_start_app"
  | "pc_pen"
  | "pc_key_down"
  | "pc_scroll"
  | "pc_big_pen"
  | "pc_small_pen"
  | "pc_eraser"
  | "pc_retrieve"
  | "pc_error";

let ctx: AudioContext | null = null;
const files = new Map<SoundName, AudioBuffer | null>();
const NAMES: SoundName[] = ["boot", "move", "select", "back", "cartOut", "cartIn", "secret", "touch", "scrollEnd", "decide", "startFrame", "cartLock", "cartUnlock", "shutter", "frameSet", "stamp", "save", "pc_send", "pc_receive", "pc_clear", "pc_start_app", "pc_pen", "pc_key_down", "pc_scroll", "pc_big_pen", "pc_small_pen", "pc_eraser", "pc_retrieve", "pc_error"];

// create the context and decode every sound up front (it starts suspended until the first click),
// so the first sounds aren't the synth fallbacks
// ?mute=1: everything still runs, nothing is heard (for testing without blasting whoever's at the computer)
export const MUTED = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("mute");
const VOL = MUTED ? 0 : 0.45;

export function preloadAudio() {
  if (ctx) return;
  ctx = new AudioContext({ latencyHint: "interactive" });
  NAMES.forEach(async (n) => {
    files.set(n, null);
    try {
      const res = await fetch(`/sounds/${n}.wav`);
      if (!res.ok) return;
      files.set(n, await ctx!.decodeAudioData(await res.arrayBuffer()));
    } catch {
      // no file, keep the synth version
    }
  });
}

export function unlockAudio() {
  preloadAudio();
  if (ctx!.state === "suspended") void ctx!.resume();
}

function tone(freq: number, start: number, dur: number, type: OscillatorType, gain = 0.12) {
  if (!ctx) return;
  const t = ctx.currentTime + start;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function thunk(start: number, gain = 0.25) {
  if (!ctx) return;
  const t = ctx.currentTime + start;
  const len = Math.floor(ctx.sampleRate * 0.05);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4);
  const src = ctx.createBufferSource();
  const f = ctx.createBiquadFilter();
  const g = ctx.createGain();
  f.type = "lowpass";
  f.frequency.value = 1800;
  g.gain.value = gain;
  src.buffer = buf;
  src.connect(f).connect(g).connect(ctx.destination);
  src.start(t);
}

export function play(name: SoundName) {
  if (MUTED) return;
  if (!ctx) return;
  const file = files.get(name);
  if (file) {
    const src = ctx.createBufferSource();
    src.buffer = file;
    src.connect(ctx.destination);
    src.start();
    return;
  }
  switch (name) {
    case "boot":
      [784, 1047, 1319, 1568].forEach((f, i) => tone(f, i * 0.09, 0.9 - i * 0.1, "sine", 0.1));
      break;
    case "move":
      tone(1400, 0, 0.04, "square", 0.04);
      break;
    case "select":
      tone(988, 0, 0.06, "square", 0.05);
      tone(1319, 0.06, 0.1, "square", 0.05);
      break;
    case "back":
      tone(1175, 0, 0.06, "square", 0.05);
      tone(880, 0.06, 0.1, "square", 0.05);
      break;
    case "cartOut":
      thunk(0, 0.2);
      tone(330, 0, 0.08, "triangle", 0.08);
      break;
    case "cartIn":
      thunk(0, 0.35);
      thunk(0.06, 0.2);
      break;
    case "touch":
      tone(1800, 0, 0.02, "square", 0.03);
      break;
    case "pc_send":
    case "pc_receive":
    case "pc_clear":
    case "pc_start_app":
    case "pc_pen":
    case "pc_key_down":
    case "pc_scroll":
    case "pc_big_pen":
    case "pc_small_pen":
    case "pc_eraser":
    case "pc_retrieve":
    case "pc_error":
    case "shutter":
    case "frameSet":
    case "stamp":
    case "save":
      tone(1200, 0, 0.05, "square", 0.04);
      break;
    case "cartUnlock":
    case "cartLock":
      thunk(0, 0.25);
      break;
    case "startFrame":
      tone(1568, 0, 0.05, "sine", 0.05);
      break;
    case "decide":
      tone(1319, 0, 0.08, "square", 0.05);
      break;
    case "scrollEnd":
      tone(220, 0, 0.06, "square", 0.04);
      break;
    case "secret":
      [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.07, 0.25, "square", 0.04));
      break;
  }
}

// background music (real DSi tracks in public/music), one at a time with a short fade
let music: HTMLAudioElement | null = null;
let musicName: string | null = null;

function fadeOut(el: HTMLAudioElement) {
  const start = el.volume;
  const t0 = performance.now();
  const step = () => {
    if (el === music) return; // it was started again (tracks are reused): stop fading it
    const k = Math.min(1, (performance.now() - t0) / 300);
    el.volume = start * (1 - k);
    if (k < 1) requestAnimationFrame(step);
    else el.pause();
  };
  step();
}

// one <audio> per track, kept and reused: opening an app again (or after preloading) starts instantly
// instead of downloading the track fresh each time
const tracks = new Map<string, HTMLAudioElement>();
function track(name: string) {
  let el = tracks.get(name);
  if (!el) {
    el = new Audio(`/music/${name}.mp3`);
    el.preload = "auto";
    tracks.set(name, el);
  }
  return el;
}

// test mode (?mute=1): let tests see which tracks are playing
if (MUTED && typeof window !== "undefined")
  (window as unknown as { __music: () => string[] }).__music = () =>
    [...tracks].filter(([, el]) => !el.paused).map(([n]) => n);

// load the app music in the background once the menu is up, so opening an app plays at once
export function preloadMusic() {
  for (const n of ["menu", "camera-take", "settings", "sound-startup", "flipnote-intro", "shop"]) track(n).load();
}

export function playMusic(name: string | null) {
  if (name === musicName) return;
  musicName = name;
  // clear "current" before fading: the fade stops itself if its track becomes current again
  const old = music;
  music = null;
  if (old) fadeOut(old);
  if (!name) return;
  // "a>b" plays a once (a startup jingle), then loops b
  const [first, then] = name.split(">");
  const el = track(first);
  el.currentTime = 0;
  // jingles (*-intro, *-title) play once; app music loops
  el.loop = !then && !/-(intro|title|startup)$/.test(first);
  el.volume = VOL;
  el.onended = then
    ? () => {
        if (musicName !== name) return;
        const loop = track(then);
        loop.currentTime = 0;
        loop.loop = true;
        loop.volume = VOL;
        void loop.play().catch(() => {});
        music = loop;
      }
    : null;
  void el.play().catch(() => {});
  music = el;
}
