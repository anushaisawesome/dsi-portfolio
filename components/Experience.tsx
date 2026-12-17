"use client";

// the three.js camera is moved imperatively each frame
/* eslint-disable react-hooks/immutability */

import { useCallback, useEffect, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { Environment, Float, Lightformer, PresentationControls } from "@react-three/drei";
import DSi, { type Director } from "./DSi";
import type { ButtonName } from "./DSiBody";
import { preloadAudio, preloadMusic, unlockAudio } from "@/lib/sound";

// the site's plain-words nav: each tab opens the DS app that holds it
const NAV: { id: string; label: string }[] = [
  { id: "cart", label: "Projects" },
  { id: "sound", label: "Visuals" },
  { id: "browser", label: "Writing" },
  { id: "camera", label: "Photos" },
  { id: "pictochat", label: "Guestbook" },
  { id: "settings", label: "About" },
];

// the page behind the DS when nothing is playing. ?bg= previews the options (default not picked yet)
const BG_OPTIONS: Record<string, string | null> = {
  ssky: "/anulog/ssky-bg-prores.mp4",
  daisuki: "/anulog/daisuki.mp4",
  studio: null,
  plum: null,
};
const BG_NAME = (() => {
  const q = new URLSearchParams(window.location.search).get("bg");
  return q && q in BG_OPTIONS ? q : "studio";
})();
const BACKDROP = BG_OPTIONS[BG_NAME];
// phones and tablets: no drag-to-tilt (a swipe on a touch screen should only ever mean the DS's touch screen)
const TOUCH = window.matchMedia("(pointer: coarse)").matches;
if (BG_NAME === "studio") document.documentElement.classList.add("light");

const KONAMI = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"];

// scroll / pinch to get close enough to see the subpixels and the rainbow
// the starting distance that fits the whole DS (and its carts) on screen: on a tall phone that's further back
function fitZ(aspect: number) {
  return Math.max(58, 18.5 / (2 * Math.tan((16 * Math.PI) / 180) * aspect));
}

function WheelZoom() {
  const { camera, gl, size } = useThree();
  const zoomed = useRef(false);
  const target = useRef(fitZ(size.width / size.height));
  // resizing / rotating the phone refits, unless someone has zoomed in themselves
  useEffect(() => {
    if (!zoomed.current) target.current = fitZ(size.width / size.height);
  }, [size.width, size.height]);
  useEffect(() => {
    const el = gl.domElement;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomed.current = true;
      target.current = Math.min(110, Math.max(14, target.current + e.deltaY * 0.03));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [gl]);
  useFrame((_, dt) => {
    camera.position.z += (target.current - camera.position.z) * Math.min(1, dt * 8);
  });
  return null;
}

// while one of my pieces plays, the DS steps aside (left, a little smaller) so the piece isn't covered.
// Phones and narrow windows keep it centred.
function Stage({ featured, children }: { featured: boolean; children: React.ReactNode }) {
  const move = useRef<THREE.Group>(null);
  const turn = useRef<THREE.Group>(null);
  const { viewport, camera } = useThree();
  useFrame((_, dt) => {
    if (!move.current || !turn.current) return;
    const vp = viewport.getCurrentViewport(camera, [0, 0, 0]);
    const on = featured && vp.width / vp.height > 1.25;
    const k = Math.min(1, dt * 2.4);
    const m = move.current;
    const tx = on ? -vp.width * 0.27 : 0;
    const ts = on ? 0.82 : 1;
    m.position.x += (tx - m.position.x) * k;
    m.scale.setScalar(m.scale.x + (ts - m.scale.x) * k);
    // a gentle quarter-turn towards the piece, around the DS's own centre (not a point below it)
    const r = turn.current;
    r.rotation.y += ((on ? 0.2 : 0) - r.rotation.y) * k;
    r.rotation.x += ((on ? -0.05 : 0) - r.rotation.x) * k;
  });
  // the DS sits 2.2 up inside its float; pivot the turn there
  return (
    <group ref={move}>
      <group position={[0, 2.2, 0]}>
        <group ref={turn}>
          <group position={[0, -2.2, 0]}>{children}</group>
        </group>
      </group>
    </group>
  );
}

export default function Experience() {
  const director = useRef<Director | null>(null);
  const [powered, setPowered] = useState(false);
  // while drawing on a photo, dragging draws instead of tilting the DS
  const [drawMode, setDrawMode] = useState(false);
  // phones: a one-time card on how to use the touch screen
  // how-to card: shown once on first visit (any device), and again from the ? button
  const [tips, setTips] = useState(() => {
    try {
      return !localStorage.getItem("dsi-tips");
    } catch {
      return false;
    }
  });
  const closeTips = () => {
    setTips(false);
    try {
      localStorage.setItem("dsi-tips", "1");
    } catch {}
  };
  const [current, setCurrent] = useState<string | null>(null);
  const [inApp, setInApp] = useState(false);
  // the how-to card waits until the boot animation has finished (first time the menu or an app shows)
  const [booted, setBooted] = useState(false);
  const bootedRef = useRef(false);
  const [featured, setFeatured] = useState(false);
  useEffect(() => {
    const id = setInterval(() => {
      setDrawMode(!!director.current?.ui.wantsDrag);
      setCurrent(director.current?.ui.currentId ?? null);
      const m = director.current?.ui.mode;
      setInApp(m === "app");
      if ((m === "menu" || m === "app") && !bootedRef.current) {
        bootedRef.current = true;
        setBooted(true);
        preloadMusic();
      }
    }, 200);
    return () => clearInterval(id);
  }, []);

  // my visuals play behind the DS; when the Sound app plays a piece, its own <video> (the one the DS
  // screen draws) is moved in here, so the piece is downloaded and decoded once
  const backdrop = useRef<HTMLVideoElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const piece = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    const on = (e: Event) => {
      const { src, el } = (e as CustomEvent<{ src: string | null; el?: HTMLVideoElement }>).detail;
      const v = backdrop.current;
      if (src && el) {
        if (piece.current !== el) {
          piece.current?.remove();
          el.className = "backdrop feature";
          el.muted = false;
          stage.current?.appendChild(el);
          piece.current = el;
        }
        v?.classList.add("hidden");
        v?.pause();
      } else {
        piece.current?.remove();
        piece.current = null;
        if (v && BACKDROP) {
          v.classList.remove("hidden");
          void v.play().catch(() => {});
        }
      }
      setFeatured(!!src);
      document.documentElement.classList.toggle("playing", !!src);
    };
    window.addEventListener("dsi-backdrop", on);
    return () => window.removeEventListener("dsi-backdrop", on);
  }, []);

  // ambient fill: a tiny, blurred copy of the playing piece fills the screen around it (like YouTube's
  // ambient mode), so a light piece (fire music daisuki) gets light surroundings and a dark one dark
  const ambient = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!featured) return;
    let raf = 0;
    const draw = () => {
      const v = piece.current;
      const c = ambient.current;
      if (v && c && v.readyState >= 2 && v.videoWidth) {
        // where the piece sits: fitted whole, pushed right on wide screens. The element is sized to exactly
        // that box so its edges can be feathered (CSS mask) into the fill behind it.
        const W = window.innerWidth;
        const H = window.innerHeight;
        const a = v.videoWidth / v.videoHeight;
        const pos = W / H > 1.25 ? 0.82 : 0.5;
        let w = W, h = W / a, x = 0, y = (H - h) / 2;
        if (W / H > a) {
          h = H;
          w = H * a;
          x = (W - w) * pos;
          y = 0;
        }
        const st = v.style;
        const want = [`${x}px`, `${y}px`, `${w}px`, `${h}px`];
        if (st.left !== want[0] || st.top !== want[1] || st.width !== want[2] || st.height !== want[3]) {
          [st.left, st.top, st.width, st.height] = want;
        }
        // the fill: made ONLY from the piece's edge pixels (never its bright middle, which the blur would
        // smear outwards and cause a seam). The canvas spans the screen plus a margin hidden by the blur.
        const M = 80;
        const ch = Math.max(8, Math.round((c.width * (H + 2 * M)) / (W + 2 * M)));
        if (c.height !== ch) c.height = ch;
        const k = c.width / (W + 2 * M);
        const X = (x + M) * k, Y = (y + M) * k, Wd = w * k, Ht = h * k;
        const vw = v.videoWidth;
        const vh = v.videoHeight;
        const g = c.getContext("2d")!;
        const e = 3; // edge strip, source px
        // left and right halves of the piece's own box: its left / right edge colours stretched in
        g.drawImage(v, 0, 0, e, vh, 0, Y, X + Wd / 2, Ht);
        g.drawImage(v, vw - e, 0, e, vh, X + Wd / 2, Y, c.width - X - Wd / 2, Ht);
        // above and below: its top / bottom edge rows
        g.drawImage(v, 0, 0, vw, e, X, 0, Wd, Y);
        g.drawImage(v, 0, vh - e, vw, e, X, Y + Ht, Wd, c.height - Y - Ht);
        // corners from the corner pixels
        g.drawImage(v, 0, 0, e, e, 0, 0, X, Y);
        g.drawImage(v, vw - e, 0, e, e, X + Wd, 0, c.width - X - Wd, Y);
        g.drawImage(v, 0, vh - e, e, e, 0, Y + Ht, X, c.height - Y - Ht);
        g.drawImage(v, vw - e, vh - e, e, e, X + Wd, Y + Ht, c.width - X - Wd, c.height - Y - Ht);
      }
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [featured]);

  const closePiece = () => director.current?.ui.key("b");
  // full screen, done the way each phone does it best: iPhone hands the piece to iOS's own video player
  // (turn the phone and it follows); elsewhere the piece goes full screen and, on Android, wide pieces lock
  // to landscape while portrait ones (Armageddon) stay upright
  const fullScreen = () => {
    const v = piece.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    if (!v) return;
    if (!v.requestFullscreen && v.webkitEnterFullscreen) return v.webkitEnterFullscreen();
    void v
      .requestFullscreen()
      .then(() => {
        const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
        if (TOUCH && o?.lock) void o.lock(v.videoWidth >= v.videoHeight ? "landscape" : "portrait").catch(() => {});
      })
      .catch(() => v.webkitEnterFullscreen?.());
  };

  const konami = useRef<string[]>([]);

  const onReady = useCallback((d: Director) => {
    director.current = d;
    if (process.env.NODE_ENV !== "production") (window as unknown as { __dsi: Director }).__dsi = d;
  }, []);

  const powerOn = () => {
    unlockAudio();
    setPowered(true);
    director.current?.intro();
  };

  const navTo = (id: string) => {
    const d = director.current;
    if (!d) return;
    // from the nav, skip the intro and go straight there
    if (!powered || d.ui.mode === "off" || d.ui.mode === "boot") {
      unlockAudio();
      setPowered(true);
      d.skip();
    }
    d.ui.openById(id);
  };

  // one place that turns a DS button (clicked on the model or pressed on the keyboard) into an action
  const press = useCallback((b: ButtonName) => {
    const d = director.current;
    if (!d) return;
    const name = { up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight" }[b as string] ?? b;
    konami.current = [...konami.current, name].slice(-KONAMI.length);
    if (konami.current.join() === KONAMI.join()) d.showSecret();
    if (d.busy()) return;
    d.ui.button(b);
  }, []);

  // holding POWER for a second switches the DS off
  const powerHeld = useRef<number | null>(null);
  const onButton = useCallback(
    (b: ButtonName, phase: "down" | "up") => {
      const d = director.current;
      if (b === "power") {
        if (phase === "down") powerHeld.current = window.setTimeout(() => {
          powerHeld.current = null;
          d?.ui.powerOff();
        }, 900);
        else if (powerHeld.current !== null) {
          clearTimeout(powerHeld.current);
          powerHeld.current = null;
          press("power");
        }
        return;
      }
      if (phase === "down") press(b);
    },
    [press],
  );

  // a swipe that ends off the screen still has to end (and snap)
  useEffect(() => {
    const end = () => director.current?.ui.endDrag();
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    return () => {
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
    };
  }, []);

  useEffect(() => {
    preloadAudio();
    const KEYMAP: Record<string, ButtonName> = {
      ArrowLeft: "left",
      ArrowRight: "right",
      ArrowUp: "up",
      ArrowDown: "down",
      Enter: "a",
      " ": "a",
      a: "a",
      Escape: "b",
      Backspace: "b",
      b: "b",
      x: "x",
      y: "y",
      q: "l",
      l: "l",
      e: "r",
      r: "r",
      s: "start",
      Shift: "select",
    };
    const onKey = (e: KeyboardEvent) => {
      // typing in a text box (the Sound app's search) isn't DS input
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      const d = director.current;
      if (!d) return;
      if (!d.busy() && e.key !== "Escape" && d.ui.typeKey(e)) {
        e.preventDefault();
        return;
      }
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const b = KEYMAP[k];
      if (b) {
        e.preventDefault();
        press(b);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [press]);

  return (
    <>
      <div className={`page-bg bg-${BG_NAME}`} />
      <canvas ref={ambient} className="ambient" width={64} height={36} />
      <div ref={stage} className="piece-stage" />
      <video ref={backdrop} className={`backdrop${BACKDROP ? "" : " hidden"}`} src={BACKDROP ?? undefined} autoPlay muted loop playsInline />
      <header className={`site-nav${BG_NAME === "studio" ? " on-light" : ""}`}>
        <button className="me" onClick={() => director.current?.ui.goHome()} title="DSi menu">
          anusha upadhyay
        </button>
        <nav>
          {NAV.map((n) => (
            <button key={n.id} className={current === n.id ? "on" : ""} onClick={() => navTo(n.id)}>
              {n.label}
            </button>
          ))}
        </nav>
      </header>
      <div
        className="stage"
        onPointerDown={() => {
          // any click during the intro skips it
          const d = director.current;
          if (powered && d?.busy() && d.ui.mode === "off") d.skip();
        }}
      >
        <Canvas
          dpr={[1, 2]}
          camera={{ position: [0, -3.5, 58], fov: 32, near: 1, far: 300 }}
          gl={{ antialias: true, alpha: true }}
          onCreated={({ gl }) => (gl.toneMappingExposure = 1.25)}
        >
          <WheelZoom />
          <ambientLight intensity={0.55} />
          <hemisphereLight args={["#e8e4ff", "#3a1830", 0.6]} />
          <directionalLight position={[6, 12, 14]} intensity={2.1} />
          <directionalLight position={[-10, 4, 10]} intensity={0.7} color="#ffe6f0" />
          {/* violet rim from behind so the DS separates from the night sky */}
          <directionalLight position={[0, 6, -14]} intensity={1.6} color="#b9a4ff" />
          <Environment resolution={256}>
            <Lightformer form="rect" intensity={5} position={[9, 16, 10]} scale={[12, 2, 1]} target={[0, 0, 0]} />
            <Lightformer form="rect" intensity={2.2} position={[-14, 2, 8]} rotation-y={Math.PI / 3} scale={[10, 2.5, 1]} />
            <Lightformer form="rect" intensity={1.4} position={[14, -3, 8]} rotation-y={-Math.PI / 3} scale={[6, 8, 1]} />
            <Lightformer form="ring" intensity={2.5} position={[5, 12, -10]} scale={5} />
            <Lightformer form="rect" intensity={0.6} position={[0, -12, 6]} rotation-x={Math.PI / 2} scale={[20, 6, 1]} />
          </Environment>
          <PresentationControls
            enabled={!drawMode && !TOUCH}
            global
            snap
            speed={1.4}
            rotation={[0, 0, 0]}
            polar={[-0.5, 0.5]}
            azimuth={[-0.7, 0.7]}
          >
            <Stage featured={featured}>
            <Float speed={1.4} rotationIntensity={0.35} floatIntensity={0.6} floatingRange={[-0.3, 0.3]}>
              <group position={[0, 2.2, 0]}>
                <DSi onReady={onReady} onButton={onButton} />
              </group>
            </Float>
            </Stage>
          </PresentationControls>
        </Canvas>
      </div>

      {!powered && (
        <div className="overlay">
          <div className="intro">
            <button className="power" onClick={powerOn}>
              press power
            </button>
            <p>or pick a tab up top</p>
          </div>
        </div>
      )}
      <div className="hint">
        {TOUCH
          ? "tap the bottom screen · swipe it to scroll · swipe right to go back · tap a cart to swap it in"
          : "click the bottom screen · drag it to scroll · Esc goes back · click a cart to swap it in"}
      </div>
      {inApp && powered && (
        <button className="home-pill" onClick={() => director.current?.ui.goHome()}>
          ⌂ menu
        </button>
      )}
      {featured && (
        <div className="piece-controls">
          <button onClick={fullScreen}>⛶ full screen</button>
          <button onClick={closePiece}>✕ close</button>
        </div>
      )}
      {tips && powered && booted && (
        <div className="tips" onPointerDown={closeTips}>
          {TOUCH ? (
            <div className="tips-card">
              <p><b>Tap</b> the bottom screen to use it</p>
              <p><b>Swipe</b> it left or right to scroll</p>
              <p><b>Swipe right</b> inside an app to go back</p>
              <p><b>⌂ menu</b> or my name takes you home</p>
              <p>or use the tabs up top</p>
              <span>tap to start</span>
            </div>
          ) : (
            <div className="tips-card">
              <p><b>Click</b> the bottom screen to use it</p>
              <p><b>Drag</b> it to scroll, or use the arrow keys</p>
              <p><b>Enter</b> opens, <b>Esc</b> goes back</p>
              <p><b>⌂ menu</b> or my name takes you home</p>
              <p><b>Drag</b> around the DS to turn it, <b>scroll</b> to zoom</p>
              <span>click to start</span>
            </div>
          )}
        </div>
      )}
      {powered && booted && !tips && (
        <button className="help-pill" onClick={() => setTips(true)} aria-label="How to use it">
          ?
        </button>
      )}
    </>
  );
}
