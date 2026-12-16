"use client";

// three.js objects (textures, materials, the screen UI) are imperative and mutated every frame,
// which the React Compiler immutability rule can't model.
/* eslint-disable react-hooks/immutability */

import { useEffect, useMemo, useRef } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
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

// the card outline seen from the front: rounded top corners, the latch notch on the left edge
// and the chamfered corner at the bottom left (traced from my R4)
const CW = 3.3;
const CH = 3.5;
const CD = 0.38;
let cardGeo: { body: THREE.ExtrudeGeometry; face: THREE.ShapeGeometry; back: THREE.ShapeGeometry } | null = null;
function cardGeometry() {
  if (cardGeo) return cardGeo;
  const x0 = -CW / 2, x1 = CW / 2, y0 = -CH / 2, y1 = CH / 2, r = 0.12, n = 0.07;
  const s = new THREE.Shape();
  s.moveTo(x0 + 0.22, y0);
  s.lineTo(x1 - r, y0);
  s.quadraticCurveTo(x1, y0, x1, y0 + r);
  s.lineTo(x1, y1 - r);
  s.quadraticCurveTo(x1, y1, x1 - r, y1);
  s.lineTo(x0 + r, y1);
  s.quadraticCurveTo(x0, y1, x0, y1 - r);
  s.lineTo(x0, y1 - 0.5);
  s.lineTo(x0 + n, y1 - 0.53);
  s.lineTo(x0 + n, y1 - 0.68);
  s.lineTo(x0, y1 - 0.71);
  s.lineTo(x0, y0 + 0.22);
  s.lineTo(x0 + 0.22, y0);
  const body = new THREE.ExtrudeGeometry(s, { depth: CD - 0.04, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2, curveSegments: 6 });
  body.translate(0, 0, -(CD - 0.04) / 2);
  const uv = (g: THREE.ShapeGeometry, flip: boolean) => {
    const pos = g.attributes.position;
    const a = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      const u = (pos.getX(i) - x0) / CW;
      a[i * 2] = flip ? 1 - u : u;
      a[i * 2 + 1] = (pos.getY(i) - y0) / CH;
    }
    g.setAttribute("uv", new THREE.BufferAttribute(a, 2));
    return g;
  };
  cardGeo = { body, face: uv(new THREE.ShapeGeometry(s, 6), false), back: uv(new THREE.ShapeGeometry(s, 6), true) };
  return cardGeo;
}

function CartBody({ id, label }: { id: CartId; label: THREE.Texture }) {
  const shell = CART_SHELL[id];
  const g = cardGeometry();
  const Z = CD / 2 + 0.003;
  if (id === "r4") {
    r4Tex ??= {
      front: photoTex("/carts/r4-front.jpg"),
      back: photoTex("/carts/r4-back.jpg"),
    };
    return (
      <group>
        <mesh geometry={g.body}>
          <meshPhysicalMaterial color="#dcdad5" roughness={0.6} />
        </mesh>
        <mesh geometry={g.face} position={[0, 0, Z]}>
          <meshStandardMaterial map={r4Tex.front} roughness={0.42} metalness={0.12} />
        </mesh>
        <mesh geometry={g.back} position={[0, 0, -Z]}>
          <meshStandardMaterial map={r4Tex.back} roughness={0.6} side={THREE.BackSide} />
        </mesh>
      </group>
    );
  }
  return (
    <group>
      <mesh geometry={g.body}>
        <meshPhysicalMaterial color={shell} roughness={0.5} clearcoat={0.25} />
      </mesh>
      {/* label sits in a shallow recess */}
      <mesh position={[-0.08, -0.22, Z - 0.004]}>
        <planeGeometry args={[2.78, 2.62]} />
        <meshStandardMaterial color="#000" transparent opacity={0.18} />
      </mesh>
      <mesh position={[-0.08, -0.22, Z]}>
        <planeGeometry args={[2.66, 2.5]} />
        <meshStandardMaterial map={label} roughness={0.55} />
      </mesh>
      {/* grip ridges */}
      {[1.3, 1.42, 1.54].map((y) => (
        <mesh key={y} position={[0, y, Z]}>
          <boxGeometry args={[2.5, 0.045, 0.02]} />
          <meshStandardMaterial color={shell} roughness={0.7} />
        </mesh>
      ))}
      {/* back: contacts at the bottom edge */}
      <mesh position={[0, -1.5, -Z]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[2.8, 0.42]} />
        <meshStandardMaterial color="#5a2a14" roughness={0.8} />
      </mesh>
      {Array.from({ length: 17 }, (_, i) => (
        <mesh key={i} position={[-1.28 + i * 0.16, -1.52, -Z - 0.002]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[0.09, 0.3]} />
          <meshStandardMaterial color="#d4a83c" metalness={0.9} roughness={0.3} />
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
        s.started = true; // skipping the intro (e.g. from the site tabs) still leaves the DS usable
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
