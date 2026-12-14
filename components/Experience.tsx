"use client";

// the three.js camera is moved imperatively each frame
/* eslint-disable react-hooks/immutability */

import { useCallback, useEffect, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Float, Lightformer, PresentationControls } from "@react-three/drei";
import DSi, { type Director } from "./DSi";
import type { ButtonName } from "./DSiBody";
import { preloadAudio, unlockAudio } from "@/lib/sound";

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
  useEffect(() => {
    const id = setInterval(() => setDrawMode(!!director.current?.ui.wantsDrag), 200);
    return () => clearInterval(id);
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
          style={{ background: "radial-gradient(ellipse at 50% 40%, #2a1520 0%, #0c0a0f 70%)" }}
        >
          <WheelZoom />
          <ambientLight intensity={0.25} />
          <directionalLight position={[6, 12, 14]} intensity={1.2} />
          <Environment resolution={256}>
            <Lightformer form="rect" intensity={4} position={[9, 16, 10]} scale={[12, 2, 1]} target={[0, 0, 0]} />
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
          <button className="power" onClick={powerOn}>
            press power
          </button>
        </div>
      )}
      <div className="hint">drag to tilt · scroll to zoom · click the screen or the DS&apos;s buttons (or arrows, enter, esc, q/e for L/R) · tap a cart to swap it in</div>
    </>
  );
}
