"use client";

// three.js objects (textures, materials, the screen UI) are imperative and mutated every frame,
// which the React Compiler immutability rule can't model.
/* eslint-disable react-hooks/immutability */

import { useEffect, useMemo, useRef } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import { makeLCDMaterial, makeScreenTexture } from "@/lib/lcdMaterial";
import { ScreenUI, W, H, type CartId } from "@/lib/screenUI";
import { drawIcon } from "@/lib/icons";
import { play, playMusic } from "@/lib/sound";
import DSiBody, { GAP, SLOT_Z, type ButtonName } from "./DSiBody";

const CART_IDS: CartId[] = ["r4", "anulog", "brain", "secret"];
const CART_LABEL: Record<CartId, { name: string; bg: string; fg: string }> = {
  r4: { name: "R4", bg: "#d9dbe0", fg: "#2b2b30" },
  anulog: { name: "anulog", bg: "#121016", fg: "#f4f0ff" },
  brain: { name: "Brain", bg: "#ffffff", fg: "#c0395f" },
  secret: { name: "100m", bg: "#f2c230", fg: "#5a3a00" },
};

// DS Game Card: 35 x 33 x 3.8 mm. Label recessed on the front, grip ridges along the top,
// contacts exposed at the bottom (the end that goes in) on the back.
const CART_SHELL: Record<CartId, string> = {
  r4: "#e9e9ec",
  anulog: "#17151b",
  brain: "#f4f4f6",
  secret: "#2a2a2f",
};

// my actual R4, photographed front and back
const photoTex = (src: string) => {
  const t = new THREE.TextureLoader().load(src);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};
let r4Tex: { front: THREE.Texture; back: THREE.Texture } | null = null;

function CartBody({ id, label }: { id: CartId; label: THREE.Texture }) {
  const shell = CART_SHELL[id];
  if (id === "r4") {
    r4Tex ??= {
      front: photoTex("/carts/r4-front.jpg"),
      back: photoTex("/carts/r4-back.jpg"),
    };
    return (
      <group>
        <RoundedBox args={[3.5, 3.3, 0.38]} radius={0.05} smoothness={3}>
          <meshPhysicalMaterial color="#e4e1dc" roughness={0.6} />
        </RoundedBox>
        <mesh position={[0, 0, 0.192]}>
          <planeGeometry args={[3.5, 3.5 * (548 / 512)]} />
          <meshStandardMaterial
            map={r4Tex.front}
            roughness={0.45}
            metalness={0.15}
          />
        </mesh>
        <mesh position={[0, 0, -0.192]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[3.5, 3.5 * (524 / 512)]} />
          <meshStandardMaterial map={r4Tex.back} roughness={0.6} />
        </mesh>
      </group>
    );
  }
  return (
    <group>
      <RoundedBox args={[3.5, 3.3, 0.38]} radius={0.05} smoothness={3}>
        <meshPhysicalMaterial color={shell} roughness={0.5} clearcoat={0.25} />
      </RoundedBox>
      {/* label sits in a shallow recess */}
      <mesh position={[0, -0.28, 0.186]}>
        <planeGeometry args={[3.08, 2.42]} />
        <meshStandardMaterial color="#000" transparent opacity={0.18} />
      </mesh>
      <mesh position={[0, -0.28, 0.19]}>
        <planeGeometry args={[2.96, 2.3]} />
        <meshStandardMaterial map={label} roughness={0.55} />
      </mesh>
      {/* grip ridges */}
      {[1.18, 1.3, 1.42].map((y) => (
        <mesh key={y} position={[0, y, 0.192]}>
          <boxGeometry args={[2.7, 0.045, 0.02]} />
          <meshStandardMaterial color={shell} roughness={0.7} />
        </mesh>
      ))}
      {/* back: contacts at the bottom edge */}
      <mesh position={[0, -1.42, -0.192]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[3.0, 0.36]} />
        <meshStandardMaterial color="#0d0d10" roughness={0.8} />
      </mesh>
      {Array.from({ length: 17 }, (_, i) => (
        <mesh
          key={i}
          position={[-1.36 + i * 0.17, -1.44, -0.194]}
          rotation={[0, Math.PI, 0]}
        >
          <planeGeometry args={[0.1, 0.26]} />
          <meshStandardMaterial
            color="#c9a24a"
            metalness={0.9}
            roughness={0.3}
          />
        </mesh>
      ))}
    </group>
  );
}

export type Director = {
  ui: ScreenUI;
  intro: () => void;
  skip: () => void;
  showSecret: () => void;
  busy: () => boolean;
};

type Step = { dur: number; run: (t: number) => void; done?: () => void };

const ease = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

function labelTexture(id: CartId) {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 100;
  const ctx = c.getContext("2d")!;
  const l = CART_LABEL[id];
  ctx.fillStyle = l.bg;
  ctx.fillRect(0, 0, 128, 100);
  ctx.imageSmoothingEnabled = false;
  drawIcon(ctx, id, 40, 8, 3);
  ctx.fillStyle = l.fg;
  ctx.font = "600 15px Helvetica, Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(l.name, 64, 88);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  // a designed label in public/carts/<id>-label.png (1184x920) replaces this placeholder
  const designed = new Image();
  designed.onload = () => {
    c.width = designed.width;
    c.height = designed.height;
    c.getContext("2d")!.drawImage(designed, 0, 0);
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = 8;
    tex.needsUpdate = true;
  };
  designed.src = `/carts/${id}-label.png`;
  return tex;
}

export default function DSi({ onReady, onButton }: { onReady: (d: Director) => void; onButton: (b: ButtonName, phase: "down" | "up") => void }) {
  const spin = useRef<THREE.Group>(null);
  const cartRefs = useRef<Record<string, THREE.Group | null>>({});
  const bottomScreen = useRef<THREE.Mesh>(null);

  const ui = useMemo(() => new ScreenUI(), []);
  const topTex = useMemo(() => makeScreenTexture(ui.top), [ui]);
  const botTex = useMemo(() => makeScreenTexture(ui.bottom), [ui]);
  const topMat = useMemo(() => makeLCDMaterial(topTex), [topTex]);
  const botMat = useMemo(() => makeLCDMaterial(botTex), [botTex]);
  const labels = useMemo(
    () => Object.fromEntries(CART_IDS.map((id) => [id, labelTexture(id)])),
    [],
  );

  // glossy cover: black + additive = only the reflections show (top is glossy, the touchscreen is softer)
  const glassTop = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: "#000",
        roughness: 0.03,
        metalness: 0,
        clearcoat: 1,
        envMapIntensity: 0.9,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    [],
  );
  const glassBot = useMemo(() => {
    const m = glassTop.clone();
    m.roughness = 0.22;
    m.clearcoatRoughness = 0.3;
    m.envMapIntensity = 0.5;
    return m;
  }, [glassTop]);

  // animation state
  const state = useRef({
    spinY: Math.PI, // starts showing its back, for the intro
    cartS: { r4: 0, anulog: 0, brain: 0, secret: 0 } as Record<CartId, number>,
    current: null as CartId | null,
    secret: false,
    steps: [] as Step[],
    stepT: 0,
    started: false,
  });

  const queue = (steps: Step[]) => {
    state.current.steps.push(...steps);
  };

  useEffect(() => {
    ui.onSound = play;
    ui.onMusic = playMusic;
    const s = state.current;
    const director: Director = {
      ui,
      busy: () => s.steps.length > 0,
      intro: () => {
        s.started = true;
        queue([
          { dur: 0.5, run: () => {} },
          { dur: 0.9, run: (t) => (s.cartS.r4 = ease(t)) },
          {
            dur: 0.35,
            run: (t) => (s.cartS.r4 = 1 + ease(t)),
            done: () => {
              play("cartIn");
              setTimeout(() => play("cartLock"), 140);
              s.current = "r4";
            },
          },
          { dur: 0.25, run: () => {} },
          {
            dur: 1.1,
            run: (t) => (s.spinY = Math.PI + Math.PI * ease(t)),
            done: () => {
              s.spinY = 0;
              ui.powerOn();
            },
          },
        ]);
      },
      skip: () => {
        s.steps = [];
        s.cartS.r4 = 2;
        s.current = "r4";
        s.spinY = 0;
        ui.skipToMenu();
      },
      showSecret: () => {
        if (s.secret) return;
        s.secret = true;
        play("secret");
      },
    };
    onReady(director);
  }, [ui, onReady]);

  const swapTo = (id: CartId) => {
    const s = state.current;
    if (s.steps.length || !s.started || id === s.current) return;
    const old = s.current;
    play("select");
    queue([
      // the eject click plays as the card is pushed and springs out
      {
        dur: 0.7,
        run: (t) => (s.spinY = Math.PI * ease(t)),
        done: () => {
          // eject: push-down click, then the unlock click as you let go and it springs out
          if (!old) return;
          play("cartOut");
          setTimeout(() => play("cartUnlock"), 140);
        },
      },
      ...(old
        ? [{ dur: 0.35, run: (t: number) => (s.cartS[old] = 2 - ease(t)) }]
        : []),
      {
        dur: 0.75,
        run: (t) => {
          if (old) s.cartS[old] = 1 - ease(t);
          s.cartS[id] = ease(t);
        },
      },
      {
        dur: 0.3,
        run: (t) => (s.cartS[id] = 1 + ease(t)),
        done: () => {
          play("cartIn");
          setTimeout(() => play("cartLock"), 140);
          s.current = id;
          ui.setCart(id);
        },
      },
      { dur: 0.2, run: () => {} },
      {
        dur: 0.8,
        run: (t) => (s.spinY = Math.PI + Math.PI * ease(t)),
        done: () => (s.spinY = 0),
      },
    ]);
  };

  // reusable maths objects
  const tmp = useMemo(
    () => ({
      fanPos: new THREE.Vector3(),
      fanQ: new THREE.Quaternion(),
      abovePos: new THREE.Vector3(),
      inPos: new THREE.Vector3(),
      slotQ: new THREE.Quaternion(),
      e: new THREE.Euler(),
      q: new THREE.Quaternion(),
    }),
    [],
  );

  useFrame((frame, rawDt) => {
    const s = state.current;
    const dt = Math.min(rawDt, 0.05);

    // run the step queue
    if (s.steps.length) {
      const step = s.steps[0];
      s.stepT += dt;
      const t = Math.min(1, s.stepT / step.dur);
      step.run(t);
      if (t >= 1) {
        step.done?.();
        s.steps.shift();
        s.stepT = 0;
      }
    }

    if (spin.current) spin.current.rotation.y = s.spinY;

    ui.update(dt);
    topTex.needsUpdate = true;
    botTex.needsUpdate = true;

    // carts: blend between the floating fan and the slot on the DS's back
    const g = spin.current;
    if (!g) return;
    g.updateMatrix();
    const time = frame.clock.elapsedTime;
    const visible = CART_IDS.filter((id) => id !== "secret" || s.secret);
    visible.forEach((id, i) => {
      const obj = cartRefs.current[id];
      if (!obj) return;
      obj.visible = true;
      const n = visible.length;
      tmp.fanPos.set(
        (i - (n - 1) / 2) * 5.2,
        -14.2 + Math.sin(time * 1.3 + i) * 0.25,
        3,
      );
      tmp.e.set(
        -0.35,
        Math.sin(time * 0.7 + i * 2) * 0.12,
        (i - (n - 1) / 2) * -0.08,
      );
      tmp.fanQ.setFromEuler(tmp.e);

      // carts live in the same parent as the spinning DS, so use its local matrix
      // the card drops straight down into the slot in the base's top edge, behind the hinge
      tmp.abovePos.set(0, 4.2, SLOT_Z - 0.35).applyMatrix4(g.matrix);
      tmp.inPos.set(0, -GAP - 1.55, SLOT_Z).applyMatrix4(g.matrix);
      tmp.slotQ.copy(g.quaternion);
      tmp.q.setFromEuler(tmp.e.set(0, Math.PI, 0));
      tmp.slotQ.multiply(tmp.q);

      const k = s.cartS[id];
      if (k <= 1) {
        obj.position.lerpVectors(tmp.fanPos, tmp.abovePos, k);
        obj.quaternion.slerpQuaternions(tmp.fanQ, tmp.slotQ, k);
      } else {
        obj.position.lerpVectors(tmp.abovePos, tmp.inPos, k - 1);
        obj.quaternion.copy(tmp.slotQ);
      }
    });
    if (!s.secret && cartRefs.current.secret)
      cartRefs.current.secret.visible = false;
  });

  const onStroke = (e: ThreeEvent<PointerEvent>, phase: "down" | "move" | "up") => {
    if (!ui.wantsDrag || !e.uv) return;
    if (phase === "move" && e.buttons === 0) return;
    e.stopPropagation();
    ui.stroke(e.uv.x * W, (1 - e.uv.y) * H, phase);
  };

  const onScreen = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 6) return;
    if (!state.current.started) return;
    if (state.current.steps.length) return;
    if (!e.uv) return;
    ui.tap(e.uv.x * W, (1 - e.uv.y) * H);
  };

  return (
    <group>
      <group ref={spin}>
        <DSiBody
          topMat={topMat}
          botMat={botMat}
          glassTop={glassTop}
          glassBot={glassBot}
          bottomScreen={bottomScreen}
          onScreen={onScreen}
          onStroke={onStroke}
          onButton={onButton}
        />
      </group>

      {/* cartridges */}
      {CART_IDS.map((id) => (
        <group
          key={id}
          ref={(o) => {
            cartRefs.current[id] = o;
          }}
          visible={id !== "secret"}
          onClick={(e) => {
            e.stopPropagation();
            if (e.delta > 6) return;
            swapTo(id);
          }}
          onPointerOver={() => (document.body.style.cursor = "pointer")}
          onPointerOut={() => (document.body.style.cursor = "")}
        >
          <CartBody id={id} label={labels[id]} />
        </group>
      ))}
    </group>
  );
}
