"use client";

// the three.js camera is moved imperatively each frame
/* eslint-disable react-hooks/immutability */

import { useCallback, useEffect, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Float, Lightformer, PresentationControls } from "@react-three/drei";
import DSi, { type Director } from "./DSi";
import type { ButtonName } from "./DSiBody";
import { preloadAudio, unlockAudio } from "@/lib/sound";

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
if (BG_NAME === "studio") document.documentElement.classList.add("light");

const KONAMI = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"];

// scroll / pinch to get close enough to see the subpixels and the rainbow
function WheelZoom() {
  const { camera, gl } = useThree();
  const target = useRef(camera.position.z);
  useEffect(() => {
    const el = gl.domElement;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      target.current = Math.min(70, Math.max(14, target.current + e.deltaY * 0.03));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [gl]);
  useFrame((_, dt) => {
    camera.position.z += (target.current - camera.position.z) * Math.min(1, dt * 8);
  });
  return null;
}

export default function Experience() {
  const director = useRef<Director | null>(null);
  const [powered, setPowered] = useState(false);
  // while drawing on a photo, dragging draws instead of tilting the DS
  const [drawMode, setDrawMode] = useState(false);
  const [current, setCurrent] = useState<string | null>(null);
  useEffect(() => {
    const id = setInterval(() => {
      setDrawMode(!!director.current?.ui.wantsDrag);
      setCurrent(director.current?.ui.currentId ?? null);
    }, 200);
    return () => clearInterval(id);
  }, []);

  // my visuals play behind the DS; the Sound app swaps in whatever it's playing
  const backdrop = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const on = (e: Event) => {
      const v = backdrop.current;
      const { src, time, paused } = (e as CustomEvent<{ src: string | null; time: number; paused?: boolean }>).detail;
      if (!v) return;
      const next = src ?? BACKDROP;
      // no video behind the DS for the plain backgrounds, until something plays
      v.classList.toggle("hidden", !next);
      if (!next) {
        v.pause();
        return;
      }
      // footage of me (not a visual) is dimmed so the DS stays the focus
      v.classList.toggle("footage", next.includes("-arm"));
      if (!v.src.endsWith(next)) {
        v.src = next;
        v.currentTime = time;
        void v.play().catch(() => {});
        return;
      }
      if (!src) return;
      // stay in step with what's on the top screen
      if (Math.abs(v.currentTime - time) > 0.25) v.currentTime = time;
      if (paused && !v.paused) v.pause();
      if (!paused && v.paused) void v.play().catch(() => {});
    };
    window.addEventListener("dsi-backdrop", on);
    return () => window.removeEventListener("dsi-backdrop", on);
  }, []);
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
      <video ref={backdrop} className={`backdrop${BACKDROP ? "" : " hidden"}`} src={BACKDROP ?? undefined} autoPlay muted loop playsInline />
      <header className={`site-nav${BG_NAME === "studio" ? " on-light" : ""}`}>
        <span className="me">anusha upadhyay</span>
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
            enabled={!drawMode}
            global
            snap
            speed={1.4}
            rotation={[0, 0, 0]}
            polar={[-0.5, 0.5]}
            azimuth={[-0.7, 0.7]}
          >
            <Float speed={1.4} rotationIntensity={0.35} floatIntensity={0.6} floatingRange={[-0.3, 0.3]}>
              <group position={[0, 2.2, 0]}>
                <DSi onReady={onReady} onButton={onButton} />
              </group>
            </Float>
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
      <div className="hint">tap the bottom screen to use it · drag to turn the DS · tap a cart to swap it in</div>
    </>
  );
}
