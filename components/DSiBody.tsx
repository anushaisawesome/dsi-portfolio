"use client";

// Placeholder DSi XL body built from primitives, laid out from photos of my real one (reference/).
// The Blender model replaces all of this later; the screens/glass materials come in from DSi.tsx.

import { useMemo, useRef, type ReactNode, type Ref } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import * as THREE from "three";

// DSi XL, closed ~161 x 91 x 21 mm. 1 unit = 1 cm.
export const BW = 16.1;
export const BH = 9.14;
export const BT = 1.06;
export const SW = 8.53; // 4.2" 4:3 screen
export const SH = 6.4;
export const GAP = 0.32;
export const HALF_Y = BH / 2 + GAP;
// the lid opens a little short of flat, so its top leans towards you (V shape)
export const LID_TILT = 0.28;
// the hinge sits towards the front; the cart slot is in the base's top edge, behind it
export const HINGE_Z = 0.42;
export const SLOT_Z = -0.3;

function decal(w: number, h: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const INK = "rgba(240,228,232,0.92)"; // the white-ish print on the body

type Props = {
  topMat: THREE.Material;
  botMat: THREE.Material;
  glassTop: THREE.Material;
  glassBot: THREE.Material;
  bottomScreen: Ref<THREE.Mesh>;
  onScreen: (e: ThreeEvent<MouseEvent>) => void;
  onStroke: (e: ThreeEvent<PointerEvent>, phase: "down" | "move" | "up") => void;
  onButton: (name: ButtonName, phase: "down" | "up") => void;
};

export type ButtonName = "up" | "down" | "left" | "right" | "a" | "b" | "x" | "y" | "l" | "r" | "start" | "select" | "power";

// a physical button: clicking it presses it in (and reports the press), releasing lets it spring back
function Btn({ name, onButton, axis = "z", depth = 0.05, children }: { name: ButtonName; onButton: Props["onButton"]; axis?: "y" | "z"; depth?: number; children: ReactNode }) {
  const g = useRef<THREE.Group>(null);
  const down = useRef(false);
  useFrame(() => {
    if (!g.current) return;
    const target = down.current ? -depth : 0;
    g.current.position[axis] += (target - g.current.position[axis]) * 0.5;
  });
  const release = () => {
    if (!down.current) return;
    down.current = false;
    onButton(name, "up");
  };
  return (
    <group
      ref={g}
      onPointerDown={(e) => {
        e.stopPropagation();
        down.current = true;
        onButton(name, "down");
      }}
      onPointerUp={(e) => {
        e.stopPropagation();
        release();
      }}
      onPointerLeave={release}
      onPointerOver={() => (document.body.style.cursor = "pointer")}
      onPointerOut={() => (document.body.style.cursor = "")}
    >
      {children}
    </group>
  );
}

// an invisible, larger touch target around a small button
function HitDisc({ r, z }: { r: number; z: number }) {
  return (
    <mesh position={[0, 0, z]}>
      <circleGeometry args={[r, 24]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} />
    </mesh>
  );
}

function DPadZone({ onButton }: { onButton: Props["onButton"] }) {
  const held = useRef<ButtonName | null>(null);
  const release = () => {
    if (held.current) onButton(held.current, "up");
    held.current = null;
  };
  return (
    <mesh
      position={[0, 0, 0.1]}
      onPointerDown={(e) => {
        e.stopPropagation();
        const p = e.object.worldToLocal(e.point.clone());
        if (Math.hypot(p.x, p.y) < 0.12) return; // dead centre: no direction
        const dir: ButtonName = Math.abs(p.x) > Math.abs(p.y) ? (p.x > 0 ? "right" : "left") : p.y > 0 ? "up" : "down";
        held.current = dir;
        onButton(dir, "down");
      }}
      onPointerUp={(e) => {
        e.stopPropagation();
        release();
      }}
      onPointerLeave={release}
      onPointerOver={() => (document.body.style.cursor = "pointer")}
      onPointerOut={() => (document.body.style.cursor = "")}
    >
      <circleGeometry args={[1.75, 32]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} />
    </mesh>
  );
}

export default function DSiBody({ topMat, botMat, glassTop, glassBot, bottomScreen, onScreen, onStroke, onButton }: Props) {
  const m = useMemo(() => {
    const inner = new THREE.MeshPhysicalMaterial({ color: "#5a1624", roughness: 0.62, metalness: 0.08, sheen: 0.3, sheenColor: new THREE.Color("#a3506a") });
    const outer = new THREE.MeshPhysicalMaterial({ color: "#5c0f22", roughness: 0.22, metalness: 0.18, clearcoat: 1, clearcoatRoughness: 0.06 });
    const recess = new THREE.MeshStandardMaterial({ color: "#3a0c16", roughness: 0.7 });
    const bezel = new THREE.MeshStandardMaterial({ color: "#09090b", roughness: 0.4 });
    const button = new THREE.MeshPhysicalMaterial({ color: "#5d1a29", roughness: 0.35, clearcoat: 0.7, clearcoatRoughness: 0.2 });
    const lens = new THREE.MeshPhysicalMaterial({ color: "#050506", roughness: 0.05, clearcoat: 1 });
    const ring = new THREE.MeshStandardMaterial({ color: "#c9c3c6", roughness: 0.25, metalness: 0.9 });
    const slot = new THREE.MeshStandardMaterial({ color: "#050405", roughness: 0.9 });
    const bump = new THREE.MeshStandardMaterial({ color: "#8a5a66", roughness: 0.8 });
    const led = (c: string) => new THREE.MeshStandardMaterial({ color: c, emissive: new THREE.Color(c), emissiveIntensity: 2.2 });
    const dec = (t: THREE.Texture) => new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.6, depthWrite: false });

    const letter = (ch: string) =>
      dec(
        decal(64, 64, (ctx, w, h) => {
          ctx.fillStyle = INK;
          ctx.font = "500 40px Helvetica, Arial, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(ch, w / 2, h / 2 + 2);
        }),
      );
    const label = (text: string, size = 30, w = 256, h = 48) =>
      dec(
        decal(w, h, (ctx) => {
          ctx.fillStyle = INK;
          ctx.font = `400 ${size}px Helvetica, Arial, sans-serif`;
          ctx.textBaseline = "middle";
          ctx.fillText(text, 4, h / 2);
        }),
      );
    const powerIcon = dec(
      decal(64, 64, (ctx) => {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 5;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(32, 34, 16, -Math.PI * 0.3, Math.PI * 1.3);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(32, 12);
        ctx.lineTo(32, 32);
        ctx.stroke();
      }),
    );
    const dpadLines = dec(
      decal(128, 128, (ctx) => {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4;
        for (const [x1, y1, x2, y2] of [
          [64, 14, 64, 34], [64, 94, 64, 114], [14, 64, 34, 64], [94, 64, 114, 64],
        ]) {
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        }
      }),
    );
    const ledIcons = dec(
      decal(192, 64, (ctx) => {
        ctx.strokeStyle = INK;
        ctx.fillStyle = INK;
        ctx.lineWidth = 4;
        // wifi
        for (let i = 1; i <= 3; i++) {
          ctx.beginPath();
          ctx.arc(32, 44, i * 9, -Math.PI * 0.78, -Math.PI * 0.22);
          ctx.stroke();
        }
        // plug
        ctx.fillRect(86, 14, 16, 18);
        ctx.fillRect(90, 6, 3, 9);
        ctx.fillRect(96, 6, 3, 9);
        ctx.fillRect(92, 32, 4, 14);
        // power
        ctx.beginPath();
        ctx.arc(152, 34, 13, -Math.PI * 0.3, Math.PI * 1.3);
        ctx.stroke();
        ctx.fillRect(150, 14, 4, 18);
      }),
    );
    const mic = label("• MIC", 26, 128, 40);
    const back = dec(
      decal(1024, 576, (ctx, w) => {
        ctx.fillStyle = INK;
        ctx.textAlign = "center";
        ctx.font = "600 30px Helvetica, Arial, sans-serif";
        ctx.fillText("SLOT-1", w / 2 - 40, 60);
        ctx.font = "400 22px Helvetica, Arial, sans-serif";
        ctx.fillText("PUSH CARD TO EJECT", w / 2 - 40, 90);
        ctx.fillRect(w / 2 - 52, 104, 24, 22);
        ctx.beginPath();
        ctx.moveTo(w / 2 - 56, 130);
        ctx.lineTo(w / 2 - 24, 130);
        ctx.lineTo(w / 2 - 40, 146);
        ctx.fill();
        ctx.font = "400 19px Helvetica, Arial, sans-serif";
        [
          "Patents issued and pending, see manual. RATING: 4.6V ⎓ 2.8W, POWER",
          "SUPPLY INPUT: 4.6V ⎓ 900mA. USE ONLY WAP-002.",
          "MADE IN CHINA   C/UTL-EUR   UTL-001(EUR)  © 2008 Nintendo",
        ].forEach((l, i) => ctx.fillText(l, w / 2 - 40, 330 + i * 26));
        ctx.font = "600 44px Helvetica, Arial, sans-serif";
        ctx.fillText("CE 0125", w / 2 - 230, 455);
        // battery cover outline
        ctx.strokeStyle = "rgba(0,0,0,0.35)";
        ctx.lineWidth = 3;
        ctx.strokeRect(w - 230, 90, 190, 430);
      }),
    );
    // logos are SVGs: draw them in the print colour once they load
    const backTex = (back as THREE.MeshStandardMaterial).map as THREE.CanvasTexture;
    const printLogo = (src: string, x: number, y: number, h: number) => {
      const img = new Image();
      img.onload = () => {
        const w = (img.width / img.height) * h;
        const tmp = document.createElement("canvas");
        tmp.width = Math.ceil(w);
        tmp.height = Math.ceil(h);
        const t = tmp.getContext("2d")!;
        t.drawImage(img, 0, 0, w, h);
        t.globalCompositeOperation = "source-in";
        t.fillStyle = INK;
        t.fillRect(0, 0, w, h);
        (backTex.image as HTMLCanvasElement).getContext("2d")!.drawImage(tmp, x - w / 2, y);
        backTex.needsUpdate = true;
      };
      img.src = src;
    };
    printLogo("/brand/Nintendo_DSi_XL_logo.svg", 472, 190, 86);
    printLogo("/brand/Nintendo.svg", 472, 485, 46);

    return { inner, outer, recess, bezel, button, lens, ring, slot, bump, led, letter, label, powerIcon, dpadLines, ledIcons, mic, back };
  }, []);

  const z = BT / 2;
  const speaker = (x: number) =>
    [[-0.35, 0.55], [0.35, 0.55], [-0.7, 0], [0, 0], [0.7, 0], [-0.35, -0.55], [0.35, -0.55], [0, 1.1], [0, -1.1]].map(([dx, dy], i) => (
      <mesh key={`${x}-${i}`} position={[x + dx * 0.55, 0.9 + dy * 0.55, z + 0.012]} material={m.bezel}>
        <circleGeometry args={[0.085, 16]} />
      </mesh>
    ));

  return (
    <group>
      {/* ---------- bottom half ---------- */}
      <group position={[0, -HALF_Y, 0]}>
        <RoundedBox args={[BW, BH, BT]} radius={0.45} smoothness={6} material={m.inner} />
        {/* screen: recess, black bezel, LCD, touch layer */}
        <mesh position={[0, 0.2, z + 0.01]} material={m.recess}>
          <planeGeometry args={[SW + 1.1, SH + 0.95]} />
        </mesh>
        <mesh position={[0, 0.2, z + 0.03]} material={m.bezel}>
          <planeGeometry args={[SW + 0.35, SH + 0.35]} />
        </mesh>
        <mesh ref={bottomScreen} position={[0, 0.2, z + 0.05]} material={botMat}
          onClick={onScreen}
          onPointerDown={(e) => onStroke(e, "down")}
          onPointerMove={(e) => onStroke(e, "move")}
          onPointerUp={(e) => onStroke(e, "up")}
        >
          <planeGeometry args={[SW, SH]} />
        </mesh>
        <mesh position={[0, 0.2, z + 0.08]} material={glassBot}>
          <planeGeometry args={[SW + 0.35, SH + 0.35]} />
        </mesh>

        {/* d-pad with its printed lines; each arm is its own hit zone */}
        <group position={[-6.25, 1.1, z + 0.08]}>
          <mesh material={m.button}>
            <boxGeometry args={[2.15, 0.7, 0.16]} />
          </mesh>
          <mesh material={m.button}>
            <boxGeometry args={[0.7, 2.15, 0.16]} />
          </mesh>
          <mesh position={[0, 0, 0.085]} material={m.dpadLines}>
            <planeGeometry args={[2.15, 2.15]} />
          </mesh>
          {/* one big touch zone for the whole d-pad: the direction comes from where you press,
              so a thumb doesn't have to land exactly on an arm of the cross */}
          <DPadZone onButton={onButton} />
        </group>

        {/* X A B Y */}
        {(
          [
            ["X", 0, 0.98],
            ["A", 0.98, 0],
            ["Y", -0.98, 0],
            ["B", 0, -0.98],
          ] as const
        ).map(([ch, x, y]) => (
          <group key={ch} position={[6.3 + x, 1.25 + y, z + 0.07]}>
            <Btn name={ch.toLowerCase() as ButtonName} onButton={onButton}>
              <HitDisc r={0.66} z={0.1} />
              <mesh rotation={[Math.PI / 2, 0, 0]} material={m.button}>
                <cylinderGeometry args={[0.43, 0.43, 0.14, 32]} />
              </mesh>
              <mesh position={[0, 0, 0.075]} material={m.letter(ch)}>
                <planeGeometry args={[0.62, 0.62]} />
              </mesh>
            </Btn>
          </group>
        ))}

        {/* START / SELECT: small round buttons, labels to the right */}
        {(
          [
            ["START", -1.95],
            ["SELECT", -2.95],
          ] as const
        ).map(([t, y]) => (
          <group key={t}>
            <Btn name={t.toLowerCase() as ButtonName} onButton={onButton} depth={0.03}>
              <group position={[5.55, y, z + 0.04]}>
                <HitDisc r={0.48} z={0.06} />
              </group>
              <mesh position={[5.55, y, z + 0.04]} rotation={[Math.PI / 2, 0, 0]} material={m.button}>
                <cylinderGeometry args={[0.27, 0.27, 0.08, 24]} />
              </mesh>
            </Btn>
            <mesh position={[6.95, y, z + 0.012]} material={m.label(t, 30)}>
              <planeGeometry args={[2.0, 0.375]} />
            </mesh>
          </group>
        ))}

        {/* POWER */}
        <mesh position={[-6.9, -3.05, z + 0.012]} material={m.label("POWER", 30)}>
          <planeGeometry args={[2.0, 0.375]} />
        </mesh>
        <Btn name="power" onButton={onButton} depth={0.03}>
          <group position={[-5.5, -3.05, z + 0.03]}>
            <HitDisc r={0.5} z={0.06} />
          </group>
          <mesh position={[-5.5, -3.05, z + 0.03]} rotation={[Math.PI / 2, 0, 0]} material={m.button}>
            <cylinderGeometry args={[0.3, 0.3, 0.06, 24]} />
          </mesh>
          <mesh position={[-5.5, -3.05, z + 0.065]} material={m.powerIcon}>
            <planeGeometry args={[0.42, 0.42]} />
          </mesh>
        </Btn>

        {/* top edge (rear, below the hinge): cart slot, DC in, L/R shoulders */}
        <mesh position={[0, BH / 2 + 0.003, SLOT_Z]} rotation={[-Math.PI / 2, 0, 0]} material={m.slot}>
          <planeGeometry args={[3.75, 0.44]} />
        </mesh>
        <mesh position={[-4.3, BH / 2 + 0.003, SLOT_Z]} rotation={[-Math.PI / 2, 0, 0]} material={m.slot}>
          <planeGeometry args={[0.45, 0.32]} />
        </mesh>
        {[3.9, 4.4].map((x) => (
          <mesh key={x} position={[x, BH / 2 + 0.003, SLOT_Z]} rotation={[-Math.PI / 2, 0, 0]} material={m.slot}>
            <circleGeometry args={[0.11, 12]} />
          </mesh>
        ))}
        {[-1, 1].map((s) => (
          <Btn key={s} name={s < 0 ? "l" : "r"} onButton={onButton} axis="y" depth={0.08}>
            <RoundedBox args={[1.9, 0.32, 0.75]} radius={0.12} position={[s * 7.05, BH / 2 - 0.02, -0.12]} material={m.button} />
          </Btn>
        ))}

        {/* back: print + battery cover */}
        <mesh position={[0, 0, -z - 0.006]} rotation={[0, Math.PI, 0]} material={m.back}>
          <planeGeometry args={[BW - 1.2, (BW - 1.2) * (576 / 1024)]} />
        </mesh>
      </group>

      {/* ---------- top half: hinge + lid, tilted towards you ---------- */}
      <group position={[0, 0, HINGE_Z]} rotation={[LID_TILT, 0, 0]}>
        {/* hinge bar with inner camera, MIC and the three LEDs at the left end */}
        <mesh position={[-0.3, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={m.inner}>
          <cylinderGeometry args={[0.5, 0.5, 14.4, 40]} />
        </mesh>
        <mesh position={[0, 0, 0.505]} material={m.lens}>
          <circleGeometry args={[0.17, 24]} />
        </mesh>
        <mesh position={[0, 0, 0.5]} material={m.ring}>
          <ringGeometry args={[0.17, 0.22, 24]} />
        </mesh>
        <mesh position={[0.95, 0, 0.505]} material={m.mic}>
          <planeGeometry args={[1.2, 0.375]} />
        </mesh>
        {(["#e6f03a", "#ff8a2a", "#38b8ff"] as const).map((c, i) => (
          <mesh key={c} position={[-7.2 + i * 0.3, 0, 0.47]} material={m.led(c)}>
            <boxGeometry args={[0.1, 0.36, 0.08]} />
          </mesh>
        ))}

        <group position={[0, HALF_Y, -HINGE_Z]}>
          <RoundedBox args={[BW, BH, BT]} radius={0.45} smoothness={6} material={m.inner} />
          {/* glossy outer shell on the back */}
          <mesh position={[0, 0, -z - 0.004]} rotation={[0, Math.PI, 0]} material={m.outer}>
            <planeGeometry args={[BW - 0.6, BH - 0.6]} />
          </mesh>
          {/* outer camera, top-right when closed */}
          <group position={[5.6, BH / 2 - 1.7, -z - 0.03]} rotation={[0, Math.PI, 0]}>
            <mesh material={m.ring}>
              <ringGeometry args={[0.5, 0.62, 40]} />
            </mesh>
            <mesh position={[0, 0, 0.003]} material={m.lens}>
              <circleGeometry args={[0.5, 40]} />
            </mesh>
            <mesh position={[-0.95, 0.25, 0]} material={m.slot}>
              <circleGeometry args={[0.1, 16]} />
            </mesh>
          </group>

          {/* top screen */}
          <mesh position={[0, 0.25, z + 0.01]} material={m.recess}>
            <planeGeometry args={[SW + 1.3, SH + 1.05]} />
          </mesh>
          <mesh position={[0, 0.25, z + 0.03]} material={m.bezel}>
            <planeGeometry args={[SW + 0.35, SH + 0.35]} />
          </mesh>
          <mesh position={[0, 0.25, z + 0.05]} material={topMat}>
            <planeGeometry args={[SW, SH]} />
          </mesh>
          <mesh position={[0, 0.25, z + 0.08]} material={glassTop}>
            <planeGeometry args={[SW + 0.35, SH + 0.35]} />
          </mesh>

          {speaker(-6.15)}
          {speaker(6.15)}
          {/* rubber bumpers */}
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 7.15, BH / 2 - 0.6, z + 0.015]} material={m.bump}>
              <planeGeometry args={[0.38, 0.38]} />
            </mesh>
          ))}
          {/* status icons above the LEDs */}
          <mesh position={[-6.85, -BH / 2 + 0.7, z + 0.012]} material={m.ledIcons}>
            <planeGeometry args={[1.2, 0.4]} />
          </mesh>
        </group>
      </group>
    </group>
  );
}
