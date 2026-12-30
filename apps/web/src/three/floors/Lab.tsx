import { LAB, MEETING_TABLES, type TableDef } from "@mmivf/shared";
import { Sparkles } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import * as THREE from "three";
import { REALISTIC } from "../realistic";
import * as Real from "./RealLab";
import { CeilingPanel, RealShell, RoomLight } from "./realParts";
import { KeyLight } from "../KeyLight";
import { Leaves } from "../foliage";
import { ParallaxWindow } from "../projections";
import { LIVE, TOGGLED } from "../StaticBatch";
import { photoTexture, Surface } from "../surfaces";
import { Bottle, CeilingLamp, makeTileTexture, PALETTE, Plant, Shell, Sign, WALL_HEIGHT } from "../Building";

type BoxDef = { minX: number; maxX: number; minZ: number; maxZ: number };
const center = (b: BoxDef) => ({ x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2, w: b.maxX - b.minX, d: b.maxZ - b.minZ });

const LIQUIDS = ["#f6a6b2", "#9fd8cb", "#f7d488", "#b9a5e6", "#ffffff", "#9cc7f0"];

function Beaker({ position, color, phase }: { position: [number, number, number]; color: string; phase: number }) {
  const liquid = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (liquid.current) liquid.current.scale.y = 0.85 + Math.sin(state.clock.elapsedTime * 1.5 + phase) * 0.08;
  });
  return (
    <group position={position}>
      <mesh position={[0, 0.14, 0]}>
        <cylinderGeometry args={[0.09, 0.1, 0.28, 12, 1, true]} />
        <meshStandardMaterial color={PALETTE.glass} transparent opacity={0.35} roughness={0.05} side={THREE.DoubleSide} />
      </mesh>
      <mesh userData={LIVE} ref={liquid} position={[0, 0.08, 0]}>
        <cylinderGeometry args={[0.085, 0.095, 0.16, 12]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.25} roughness={0.2} />
      </mesh>
    </group>
  );
}

function LabBench({ box, label }: { box: BoxDef; label: string }) {
  if (REALISTIC) return <Real.Bench box={box} label={label} />;
  const c = center(box);
  return (
    <group position={[c.x, 0, c.z]}>
      <mesh position={[0, 0.45, 0]}>
        <boxGeometry args={[c.w, 0.9, c.d]} />
        <meshStandardMaterial color="#e9eef2" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.92, 0]}>
        <boxGeometry args={[c.w + 0.1, 0.05, c.d + 0.1]} />
        <meshStandardMaterial color="#2d3238" roughness={0.4} />
      </mesh>
      {/* reagent shelf */}
      <mesh position={[0, 1.55, -c.d / 2 + 0.12]}>
        <boxGeometry args={[c.w, 0.04, 0.3]} />
        <Surface kind="steel" color={PALETTE.steel} metalness={0.6} roughness={0.3} />
      </mesh>
      {[-c.w / 2 + 0.1, c.w / 2 - 0.1].map((x) => (
        <mesh key={x} position={[x, 1.25, -c.d / 2 + 0.12]}>
          <boxGeometry args={[0.04, 0.65, 0.04]} />
          <Surface kind="steel" color={PALETTE.steel} metalness={0.6} roughness={0.3} />
        </mesh>
      ))}
      {Array.from({ length: 10 }, (_, i) => (
        <Bottle key={i} kind={i % 3 === 0 ? "dropper" : "jar"} color={LIQUIDS[i % LIQUIDS.length] as string} position={[-c.w / 2 + 0.5 + i * ((c.w - 1) / 9), 1.57, -c.d / 2 + 0.12]} scale={0.9} />
      ))}
      {Array.from({ length: 7 }, (_, i) => (
        <Beaker key={i} position={[-c.w / 2 + 0.6 + i * ((c.w - 1.2) / 6), 0.95, 0.15]} color={LIQUIDS[(i + 2) % LIQUIDS.length] as string} phase={i} />
      ))}
      {/* microscope */}
      <group position={[c.w / 2 - 0.6, 0.95, 0.1]}>
        <mesh position={[0, 0.03, 0]}>
          <boxGeometry args={[0.3, 0.06, 0.3]} />
          <meshStandardMaterial color="#f4f4f4" />
        </mesh>
        <mesh position={[0, 0.25, -0.08]} rotation={[0.3, 0, 0]}>
          <cylinderGeometry args={[0.04, 0.05, 0.45, 10]} />
          <meshStandardMaterial color="#e6e6e6" />
        </mesh>
      </group>
      <Sign text={label} position={[0, 0.6, c.d / 2 + 0.01]} width={2.6} height={0.3} color={PALETTE.brand} px={110} />
    </group>
  );
}

function StabilityChambers() {
  if (REALISTIC) return <Real.Chambers />;
  const c = center(LAB.stability);
  // The row runs along its longer side; a north–south strip rotates so the doors face east.
  const vertical = c.d > c.w;
  const len = vertical ? c.d : c.w;
  const dep = vertical ? c.w : c.d;
  const n = 4;
  return (
    <group>
      <group position={[c.x, 0, c.z]} rotation={[0, vertical ? Math.PI / 2 : 0, 0]}>
        {Array.from({ length: n }, (_, i) => {
          const w = len / n;
          const x = -len / 2 + w / 2 + i * w;
          return (
            <group key={i} position={[x, 0, 0]}>
              <mesh position={[0, 1.2, 0]}>
                <boxGeometry args={[w - 0.1, 2.4, dep]} />
                <Surface kind="steel" color="#dfe5ea" metalness={0.3} roughness={0.4} />
              </mesh>
              <mesh position={[0, 1.35, dep / 2 + 0.01]}>
                <planeGeometry args={[w - 0.5, 1.5]} />
                <meshStandardMaterial color="#a9d8f0" emissive="#7cc5ea" emissiveIntensity={0.5} transparent opacity={0.8} />
              </mesh>
              {[0.85, 1.35, 1.85].map((y) => (
                <mesh key={y} position={[0, y, dep / 2 - 0.1]}>
                  <boxGeometry args={[w - 0.6, 0.02, 0.2]} />
                  <meshStandardMaterial color="#f2f2f2" />
                </mesh>
              ))}
              <Sign text={`${25 + i * 5}°C`} position={[0, 2.25, dep / 2 + 0.02]} width={0.8} height={0.2} color="#2f8f8a" px={150} background="#0f1a1f" />
            </group>
          );
        })}
      </group>
      {vertical ? (
        <Sign text="STABILITY TEST" position={[c.x + dep / 2 + 0.35, 2.75, c.z]} rotation={[0, 0.85, 0]} width={3.4} height={0.38} color={PALETTE.brand} px={130} />
      ) : (
        <Sign text="STABILITY TEST" position={[c.x, 2.85, c.z + dep / 2 + 0.02]} width={3.4} height={0.38} color={PALETTE.brand} px={130} />
      )}
    </group>
  );
}

/** Floating molecule (active ingredient research). */
function Hologram() {
  const mol = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (mol.current) {
      mol.current.rotation.y += Math.min(dt, 0.1) * 0.6;
      mol.current.rotation.x += Math.min(dt, 0.1) * 0.15;
    }
  });
  const atoms: [number, number, number, string][] = [
    [0, 0, 0, "#ff8fab"],
    [0.55, 0.3, 0, "#9fd8cb"],
    [-0.55, 0.3, 0.1, "#9fd8cb"],
    [0, -0.55, 0.3, "#f7d488"],
    [0.3, 0.1, -0.55, "#b9a5e6"],
    [-0.3, -0.2, -0.5, "#ffffff"],
  ];
  const h = LAB.hologram;
  return (
    <group position={[h.x, 0, h.z]}>
      <mesh position={[0, 0.2, 0]}>
        <cylinderGeometry args={[h.r, h.r + 0.1, 0.4, 32]} />
        <meshStandardMaterial color="#26303a" metalness={0.5} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.41, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[h.r - 0.1, 32]} />
        <meshBasicMaterial color="#7fe3ff" transparent opacity={0.5} toneMapped={false} />
      </mesh>
      <mesh position={[0, 1.2, 0]}>
        <cylinderGeometry args={[h.r - 0.15, h.r - 0.1, 1.6, 32, 1, true]} />
        <meshBasicMaterial color="#7fe3ff" transparent opacity={0.08} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
      </mesh>
      <group userData={LIVE} ref={mol} position={[0, 1.4, 0]}>
        {atoms.map(([x, y, z, color], i) => (
          <mesh key={i} position={[x, y, z]}>
            <sphereGeometry args={[i === 0 ? 0.2 : 0.13, 14, 10]} />
            <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.7} />
          </mesh>
        ))}
        {atoms.slice(1).map(([x, y, z], i) => {
          const v = new THREE.Vector3(x, y, z);
          const len = v.length();
          const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.clone().normalize());
          return (
            <mesh key={i} position={[x / 2, y / 2, z / 2]} quaternion={q}>
              <cylinderGeometry args={[0.03, 0.03, len, 6]} />
              <meshStandardMaterial color="#d8f6ff" emissive="#7fe3ff" emissiveIntensity={0.5} />
            </mesh>
          );
        })}
      </group>
      <Sparkles count={20} scale={[1.6, 1.6, 1.6]} position={[0, 1.4, 0]} size={2} speed={0.4} color="#9feaff" />
      <pointLight position={[0, 1.6, 0]} intensity={3} distance={5} color="#8fe6ff" />
    </group>
  );
}

function DesignDesk({ box, label, mood }: { box: BoxDef; label: string; mood: string[] }) {
  if (REALISTIC) return <Real.Desk box={box} label={label} mood={mood} />;
  const c = center(box);
  return (
    <group position={[c.x, 0, c.z]}>
      <mesh position={[0, 0.75, 0]}>
        <boxGeometry args={[c.w, 0.05, c.d]} />
        <Surface kind="wood" color={PALETTE.wood} roughness={0.6} />
      </mesh>
      {[-c.w / 2 + 0.15, c.w / 2 - 0.15].map((x) => (
        <mesh key={x} position={[x, 0.37, 0]}>
          <boxGeometry args={[0.06, 0.74, c.d - 0.1]} />
          <meshStandardMaterial color={PALETTE.ink} />
        </mesh>
      ))}
      {[-1.4, 0, 1.4].map((x, i) => (
        <group key={x} position={[x, 0.78, -0.25]}>
          <mesh position={[0, 0.32, 0]}>
            <boxGeometry args={[0.95, 0.56, 0.04]} />
            <meshStandardMaterial color="#121216" />
          </mesh>
          <mesh position={[0, 0.32, 0.025]}>
            <planeGeometry args={[0.88, 0.5]} />
            <meshBasicMaterial color={mood[i % mood.length]} toneMapped={false} />
          </mesh>
          <mesh position={[0, 0.02, 0]}>
            <boxGeometry args={[0.2, 0.04, 0.15]} />
            <meshStandardMaterial color="#2b2b30" />
          </mesh>
        </group>
      ))}
      {/* packaging mock-ups */}
      <Bottle kind="pump" color={mood[0] as string} position={[-2.1, 0.78, 0.25]} scale={1.3} />
      <Bottle kind="tube" color={mood[1] as string} position={[2.1, 0.78, 0.25]} scale={1.3} />
      <Sign text={label} position={[0, 0.45, c.d / 2 + 0.01]} width={2.4} height={0.28} color={PALETTE.brand} px={100} />
    </group>
  );
}

function ConsultTable({ table }: { table: TableDef }) {
  if (REALISTIC) return <Real.RoundTable table={table} />;
  const { x, z } = table;
  // The owner's table gets an executive dark-wood finish; consultation tables stay white.
  const owner = table.id === "owner";
  const radius = owner ? 0.85 : 1.0;
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.74, 0]}>
        <cylinderGeometry args={[radius, radius, 0.05, 28]} />
        {owner ? <Surface kind="wood" color="#4a3b2d" roughness={0.45} /> : <meshStandardMaterial color="#ffffff" roughness={0.35} />}
      </mesh>
      <mesh position={[0, 0.37, 0]}>
        <cylinderGeometry args={[0.08, 0.3, 0.74, 10]} />
        <meshStandardMaterial color={PALETTE.gold} metalness={0.7} roughness={0.3} />
      </mesh>
      {table.seats.map((seat, i) => {
        return (
          <mesh key={i} position={[seat.x - x, 0.45, seat.z - z]}>
            <cylinderGeometry args={[0.24, 0.24, 0.1, 14]} />
            <meshStandardMaterial color={owner ? "#d9d2c3" : PALETTE.mist} roughness={0.9} />
          </mesh>
        );
      })}
      <Bottle kind="dropper" color="#dfe8c6" position={[0.2, 0.77, 0]} />
      <Bottle kind="jar" color="#ffffff" position={[-0.25, 0.77, 0.15]} />
    </group>
  );
}

function LegalDesk() {
  if (REALISTIC) return <Real.LegalDesk />;
  const c = center(LAB.legalDesk);
  return (
    <group position={[c.x, 0, c.z]}>
      <mesh position={[0, 0.5, 0]}>
        <boxGeometry args={[c.w, 1, c.d]} />
        <meshStandardMaterial color={PALETTE.brand} roughness={0.6} />
      </mesh>
      <mesh position={[0, 1.02, 0]}>
        <boxGeometry args={[c.w + 0.1, 0.05, c.d + 0.1]} />
        <meshStandardMaterial color={PALETTE.cream} roughness={0.4} />
      </mesh>
      {/* stacks of documents */}
      {[-1.6, -0.8, 1.2].map((x, i) => (
        <mesh key={x} position={[x, 1.08 + i * 0.03, 0]}>
          <boxGeometry args={[0.45, 0.08 + i * 0.06, 0.6]} />
          <meshStandardMaterial color="#fbfbf7" />
        </mesh>
      ))}
      <Sign text="LEGAL · BPOM · HALAL · HKI" position={[0, 0.6, c.d / 2 + 0.01]} width={3.6} height={0.3} color="#f2e8c9" px={110} />
    </group>
  );
}

// ---------------------------------------------------------------- Arrival corridor (reference photo)

const CORRIDOR_H = 3.05;
const MUSTARD = "#e0a21c";
const MUSTARD_DARK = "#c78e12";
const PURPLE = "#7b5ea7";

/** Deterministic RNG so the peg wall and QR pattern never change between renders. */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvasTexture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d") as CanvasRenderingContext2D);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

const roundRect = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
};

/** "YOUR PRODUCT IS READY / LET'S MAKE IT SEEN" wall print with service icons and a QR corner. */
function useMuralTexture(): THREE.CanvasTexture {
  return useMemo(
    () =>
      canvasTexture(1280, 620, (ctx) => {
        const yellow = "#f0b32a";
        ctx.fillStyle = "#fbfbfa";
        ctx.fillRect(0, 0, 1280, 620);
        // thin rounded yellow frame, broken at the top like the print
        ctx.strokeStyle = yellow;
        ctx.lineWidth = 6;
        roundRect(ctx, 34, 34, 1212, 552, 28);
        ctx.stroke();
        ctx.fillStyle = "#fbfbfa";
        ctx.fillRect(90, 20, 560, 30);
        // headline
        ctx.fillStyle = "#17171a";
        ctx.font = "800 62px Nunito, sans-serif";
        ctx.fillText("YOUR PRODUCT IS READY.", 80, 128);
        ctx.fillStyle = yellow;
        ctx.fillText("LET'S MAKE IT SEEN.", 80, 198);
        ctx.fillStyle = "#17171a";
        ctx.fillRect(80, 220, 70, 7);
        ctx.font = "900 110px Georgia, serif";
        ctx.fillText("“", 900, 150);
        // sub copy
        ctx.fillStyle = "#3d3d42";
        ctx.font = "600 30px Nunito, sans-serif";
        ctx.fillText("Our after-sales creative services help", 80, 280);
        ctx.fillText("your brand stand out and grow", 80, 318);
        // four service icons with labels
        const cells: { label: [string, string]; icon: (cx: number, cy: number) => void }[] = [
          {
            label: ["BRAND", "VISUAL DESIGN"],
            icon: (cx, cy) => {
              ctx.fillStyle = "#17171a";
              ctx.fillRect(cx - 34, cy - 14, 68, 42);
              ctx.save();
              ctx.translate(cx, cy - 22);
              ctx.rotate(-0.18);
              ctx.fillRect(-36, -12, 72, 18);
              ctx.restore();
              ctx.fillStyle = "#fbfbfa";
              ctx.beginPath();
              ctx.moveTo(cx - 8, cy - 4);
              ctx.lineTo(cx + 12, cy + 7);
              ctx.lineTo(cx - 8, cy + 18);
              ctx.closePath();
              ctx.fill();
            },
          },
          {
            label: ["BEAUTY", "PRODUCT VIDEO"],
            icon: (cx, cy) => {
              ctx.fillStyle = "#17171a";
              roundRect(ctx, cx - 34, cy - 18, 68, 46, 8);
              ctx.fill();
              ctx.fillRect(cx - 12, cy - 26, 24, 10);
              ctx.fillStyle = "#fbfbfa";
              ctx.beginPath();
              ctx.arc(cx, cy + 5, 13, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = "#17171a";
              ctx.beginPath();
              ctx.arc(cx, cy + 5, 7, 0, Math.PI * 2);
              ctx.fill();
            },
          },
          {
            label: ["CONCEPTUAL", "PHOTOSHOOT"],
            icon: (cx, cy) => {
              ctx.strokeStyle = "#17171a";
              ctx.lineWidth = 6;
              roundRect(ctx, cx - 32, cy - 16, 64, 44, 8);
              ctx.stroke();
              ctx.beginPath();
              ctx.arc(cx, cy + 6, 12, 0, Math.PI * 2);
              ctx.stroke();
              ctx.fillStyle = "#17171a";
              ctx.fillRect(cx + 14, cy - 10, 10, 8);
            },
          },
          {
            label: ["VISUAL CONTENT", "EXPERIENCE"],
            icon: (cx, cy) => {
              ctx.strokeStyle = "#17171a";
              ctx.lineWidth = 6;
              ctx.beginPath();
              ctx.moveTo(cx, cy - 24);
              ctx.lineTo(cx + 26, cy - 10);
              ctx.lineTo(cx + 26, cy + 16);
              ctx.lineTo(cx, cy + 30);
              ctx.lineTo(cx - 26, cy + 16);
              ctx.lineTo(cx - 26, cy - 10);
              ctx.closePath();
              ctx.stroke();
              ctx.beginPath();
              ctx.moveTo(cx - 26, cy - 10);
              ctx.lineTo(cx, cy + 4);
              ctx.lineTo(cx + 26, cy - 10);
              ctx.moveTo(cx, cy + 4);
              ctx.lineTo(cx, cy + 30);
              ctx.stroke();
            },
          },
        ];
        cells.forEach((cell, i) => {
          const cx = 170 + i * 240;
          cell.icon(cx, 392);
          ctx.fillStyle = "#17171a";
          ctx.font = "800 22px Nunito, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText(cell.label[0], cx, 462);
          ctx.fillText(cell.label[1], cx, 490);
          ctx.textAlign = "left";
          if (i > 0) {
            ctx.strokeStyle = "#c9c9cc";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(cx - 120, 356);
            ctx.lineTo(cx - 120, 492);
            ctx.stroke();
          }
        });
        // QR code corner
        const rng = mulberry32(20261114);
        ctx.strokeStyle = yellow;
        ctx.lineWidth = 6;
        roundRect(ctx, 78, 512, 96, 96, 14);
        ctx.stroke();
        ctx.fillStyle = "#17171a";
        const cellPx = 80 / 11;
        for (let y = 0; y < 11; y++) {
          for (let x = 0; x < 11; x++) {
            const corner = (x < 3 && y < 3) || (x > 7 && y < 3) || (x < 3 && y > 7);
            if (corner ? (x + y) % 2 === 0 : rng() > 0.52) ctx.fillRect(86 + x * cellPx, 520 + y * cellPx, cellPx - 1, cellPx - 1);
          }
        }
        ctx.font = "800 24px Nunito, sans-serif";
        ctx.fillText("SEE WHAT", 196, 552);
        ctx.fillText("WE DO", 196, 582);
        ctx.strokeStyle = yellow;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(320, 578);
        ctx.lineTo(352, 552);
        ctx.moveTo(352, 552);
        ctx.lineTo(340, 552);
        ctx.moveTo(352, 552);
        ctx.lineTo(352, 564);
        ctx.stroke();
        // call to action
        ctx.fillStyle = yellow;
        ctx.beginPath();
        ctx.arc(475, 560, 26, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#17171a";
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(462, 560);
        ctx.lineTo(488, 560);
        ctx.moveTo(478, 550);
        ctx.lineTo(488, 560);
        ctx.lineTo(478, 570);
        ctx.stroke();
        ctx.fillStyle = "#17171a";
        ctx.font = "800 24px Nunito, sans-serif";
        ctx.fillText("LET'S CREATE CONTENT", 520, 552);
        ctx.fillText("THAT SELLS YOUR BRAND", 520, 582);
        ctx.font = "900 110px Georgia, serif";
        ctx.fillText("”", 900, 600);
      }),
    [],
  );
}

/** Pastel 3D-letter slogan drawn onto a transparent plane over the peg wall. */
function useSloganTexture(): THREE.CanvasTexture {
  return useMemo(
    () =>
      canvasTexture(512, 512, (ctx) => {
        const colors = ["#7fc8c9", "#8bc98b", "#f2a7c3", "#f5d76e", "#9db8e8", "#f0b32a"];
        const rng = mulberry32(90210);
        ctx.font = "900 86px Nunito, sans-serif";
        ctx.textAlign = "left";
        const lines = ["BE GOOD.", "DO GOOD.", "FEEL GOOD."];
        lines.forEach((line, li) => {
          let x = 26;
          const y = 140 + li * 140;
          for (const ch of line) {
            const w = ctx.measureText(ch).width;
            if (ch !== " ") {
              ctx.fillStyle = "rgba(90,60,0,0.35)";
              ctx.fillText(ch, x + 5, y + 6 + (rng() - 0.5) * 8);
              ctx.fillStyle = colors[Math.floor(rng() * colors.length)] as string;
              ctx.fillText(ch, x, y + (rng() - 0.5) * 8);
            }
            x += w - 2;
          }
        });
      }),
    [],
  );
}

/** Mustard peg-board wall: scattered studs on the corridor-facing panel and the corner stub. */
function PegWall() {
  const { geometry, pegs } = useMemo(() => {
    const rng = mulberry32(48151623);
    const c = LAB.corridor;
    const list: { position: [number, number, number]; rotation: [number, number, number]; r: number; len: number }[] = [];
    // east-facing panel beside the lift (z along the corridor)
    for (let i = 0; i < 64; i++) {
      const r = 0.03 + rng() * 0.028;
      const len = 0.05 + rng() * 0.1;
      list.push({ position: [c.westWallNorth.maxX + 0.02 + len / 2, 0.18 + rng() * 2.55, -10.92 + rng() * 2.44], rotation: [0, 0, -Math.PI / 2], r, len });
    }
    // north-facing corner stub panel
    for (let i = 0; i < 14; i++) {
      const r = 0.03 + rng() * 0.025;
      const len = 0.05 + rng() * 0.08;
      list.push({ position: [c.pegStub.minX + 0.06 + rng() * 0.42, 0.25 + rng() * 2.4, c.pegStub.minZ - 0.01 - len / 2], rotation: [Math.PI / 2, 0, 0], r, len });
    }
    return { geometry: new THREE.CylinderGeometry(1, 1, 1, 10), pegs: list };
  }, []);
  const slogan = useSloganTexture();
  const c = LAB.corridor;
  const panel = { x: c.westWallNorth.maxX + 0.015, zMin: -11, zMax: c.pegStub.maxZ };
  return (
    <group>
      {/* corridor-facing mustard panel */}
      <mesh position={[panel.x, 1.47, (panel.zMin + panel.zMax) / 2]}>
        <boxGeometry args={[0.05, 2.94, panel.zMax - panel.zMin]} />
        <meshStandardMaterial color={MUSTARD} roughness={0.55} />
      </mesh>
      {/* corner stub wrapping toward the lift */}
      <mesh position={[(c.pegStub.minX + c.pegStub.maxX) / 2, 1.47, (c.pegStub.minZ + c.pegStub.maxZ) / 2]}>
        <boxGeometry args={[c.pegStub.maxX - c.pegStub.minX, 2.94, c.pegStub.maxZ - c.pegStub.minZ]} />
        <meshStandardMaterial color={MUSTARD} roughness={0.55} />
      </mesh>
      {pegs.map((p, i) => (
        <mesh key={i} geometry={geometry} position={p.position} rotation={p.rotation} scale={[p.r, p.len, p.r]}>
          <meshStandardMaterial color={i % 3 === 0 ? MUSTARD_DARK : MUSTARD} roughness={0.5} />
        </mesh>
      ))}
      {/* pastel "BE GOOD. DO GOOD. FEEL GOOD." letters, angled so the fixed camera can read them */}
      <mesh position={[panel.x + 0.3, 1.62, -9.85]} rotation={[0, Math.PI / 2 - 0.7, 0]}>
        <planeGeometry args={[1.9, 1.9]} />
        <meshBasicMaterial map={slogan} transparent toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      {/* small white security camera on top of the yellow wall (a prop in the realistic look) */}
      <group visible={!REALISTIC} position={[c.westWallNorth.maxX + 0.12, 2.98, -10.55]}>
        <mesh>
          <cylinderGeometry args={[0.045, 0.045, 0.1, 10]} />
          <meshStandardMaterial color="#f2f2f2" roughness={0.4} />
        </mesh>
        <mesh position={[0.07, -0.02, 0]} rotation={[0, 0, -1]}>
          <cylinderGeometry args={[0.05, 0.065, 0.14, 10]} />
          <meshStandardMaterial color="#fafafa" roughness={0.35} />
        </mesh>
        <mesh position={[0.12, -0.065, 0]} rotation={[0, 0, -1]}>
          <circleGeometry args={[0.04, 10]} />
          <meshBasicMaterial color="#1b2026" />
        </mesh>
      </group>
    </group>
  );
}

/** Purple rounded window frame looking into a bright content studio. */
function StudioWindow({ z }: { z: number }) {
  const x = LAB.corridor.eastBlock.minX;
  const w = 1.8;
  const h = 1.1;
  const t = 0.1;
  return (
    <group position={[x - 0.01, 1.5, z]} rotation={[0, -Math.PI / 2, 0]}>
      {/* the studio behind the glass, with real depth from parallax mapping */}
      <ParallaxWindow width={w} height={h} />
      {/* rounded purple frame */}
      {(
        [
          [0, h / 2, w + t * 2, t],
          [0, -h / 2, w + t * 2, t],
          [-w / 2 - t / 2, 0, t, h + t * 2],
          [w / 2 + t / 2, 0, t, h + t * 2],
        ] as const
      ).map(([px, py, pw, ph], i) => (
        <mesh key={i} position={[px, py, 0]}>
          <boxGeometry args={[pw, ph, 0.12]} />
          <meshStandardMaterial color={PURPLE} roughness={0.45} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Entrance corridor between the lift and the lab, recreated from the user's reference photo:
 * glossy white walls, a creative-services mural and purple studio windows on the left, the mustard
 * peg wall with the pastel slogan on the right, downlights and a bright doorway at the far end.
 */
function ArrivalCorridor({ selfPos }: { selfPos: RefObject<{ x: number; z: number }> }) {
  const mural = useMuralTexture();
  const c = LAB.corridor;
  const wallN = c.westWallNorth;
  const wallS = c.westWallSouth;
  const east = c.eastBlock;
  const innerMinX = wallN.maxX;
  const innerMaxX = east.minX;
  const cx = (innerMinX + innerMaxX) / 2;
  const west = { minX: wallN.minX, maxX: wallN.maxX, minZ: wallN.minZ, maxZ: wallS.maxZ };
  const gapMid = (wallN.maxZ + wallS.minZ) / 2;
  return (
    <group>
      {/* inner wall (corridor ↔ studio) in two segments around the mezzanine opening */}
      {[wallN, wallS].map((w, i) => (
        <mesh key={i} position={[(w.minX + w.maxX) / 2, CORRIDOR_H / 2, (w.minZ + w.maxZ) / 2]}>
          <boxGeometry args={[w.maxX - w.minX, CORRIDOR_H, w.maxZ - w.minZ]} />
          <meshStandardMaterial color="#f4f6f7" roughness={0.25} metalness={0.05} />
        </mesh>
      ))}
      {/* header over the opening to the mezzanine walkway */}
      <mesh position={[(wallN.minX + wallN.maxX) / 2, CORRIDOR_H - 0.25, gapMid]}>
        <boxGeometry args={[wallN.maxX - wallN.minX, 0.5, wallS.minZ - wallN.maxZ]} />
        <meshStandardMaterial color="#f4f6f7" roughness={0.25} metalness={0.05} />
      </mesh>
      <mesh position={[(wallN.minX + wallN.maxX) / 2, CORRIDOR_H - 0.53, gapMid]}>
        <boxGeometry args={[wallN.maxX - wallN.minX + 0.02, 0.06, wallS.minZ - wallN.maxZ + 0.02]} />
        <meshStandardMaterial color={PURPLE} roughness={0.45} />
      </mesh>
      {/* angled sign so the north-facing camera can read where the opening leads */}
      <OutOfTheWay selfPos={selfPos} when={(me) => me.x > wallN.maxX && me.z < gapMid + 0.9}>
        <Sign
          text="← MEZZANINE · RUANG OWNER"
          position={[wallN.maxX + 0.74, 2.18, gapMid + 0.75]}
          rotation={[0, 0.85, 0]}
          width={1.9}
          height={0.26}
          color="#3d3d42"
          px={110}
          background="#fbfbfa"
        />
      </OutOfTheWay>
      {/* mural/showcase block out to the east facade */}
      <mesh position={[(east.minX + east.maxX) / 2, CORRIDOR_H / 2, (east.minZ + east.maxZ) / 2]}>
        <boxGeometry args={[east.maxX - east.minX, CORRIDOR_H, east.maxZ - east.minZ]} />
        <meshStandardMaterial color="#f4f6f7" roughness={0.25} metalness={0.05} />
      </mesh>
      {/* glossy marble corridor floor */}
      <mesh position={[cx, 0.006, (west.minZ + east.maxZ) / 2]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[innerMaxX - innerMinX, east.maxZ - west.minZ]} />
        {REALISTIC ? <Surface kind="photo-marble" color="#f2f3f3" roughness={0.14} /> : <meshStandardMaterial color="#e6e8ea" roughness={0.12} metalness={0.2} />}
      </mesh>
      {/* dropped white ceiling with downlights */}
      <mesh position={[(west.minX + east.maxX) / 2, CORRIDOR_H, (west.minZ + east.maxZ) / 2]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[east.maxX - west.minX, east.maxZ - west.minZ]} />
        <meshStandardMaterial color="#fbfbfa" roughness={0.9} />
      </mesh>
      {REALISTIC && [-9, -5.5, -2].map((z) => <CeilingPanel key={z} at={[cx, CORRIDOR_H - 0.015, z]} w={0.3} d={1.8} power={26} color="#fff6ea" />)}
      {[-9.5, -7, -4.5, -2, 0.5].map((z) => (
        <mesh key={z} position={[cx, CORRIDOR_H - 0.01, z]} rotation={[Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.09, 12]} />
          <meshBasicMaterial color="#fff7e6" toneMapped={false} />
        </mesh>
      ))}
      {!REALISTIC && [-7.5, -2.5, 1.5].map((z) => (
        <pointLight key={z} position={[cx, CORRIDOR_H - 0.35, z]} intensity={5} distance={6.5} decay={1.7} color="#fff3df" />
      ))}
      {/* skirting lines along both walls */}
      {[wallN, wallS].map((w, i) => (
        <mesh key={i} position={[innerMinX + 0.015, 0.05, (w.minZ + w.maxZ) / 2]}>
          <boxGeometry args={[0.03, 0.1, w.maxZ - w.minZ]} />
          <meshStandardMaterial color={PALETTE.steel} metalness={0.6} roughness={0.35} />
        </mesh>
      ))}
      <mesh position={[innerMaxX - 0.015, 0.05, (east.minZ + east.maxZ) / 2]}>
        <boxGeometry args={[0.03, 0.1, east.maxZ - east.minZ]} />
        <meshStandardMaterial color={PALETTE.steel} metalness={0.6} roughness={0.35} />
      </mesh>
      {/* after-sales creative services mural (left wall) */}
      <mesh position={[innerMaxX - 0.01, 1.5, -6.9]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[5.6, 2.7]} />
        <meshBasicMaterial map={mural} toneMapped={false} />
      </mesh>
      <StudioWindow z={-1.8} />
      <StudioWindow z={0.6} />
      <PegWall />
      {/* lab doorway at the south end of the corridor */}
      <group>
        <mesh position={[(west.minX + innerMaxX) / 2, CORRIDOR_H - 0.25, west.maxZ]}>
          <boxGeometry args={[innerMaxX - west.minX, 0.5, 0.3]} />
          <meshStandardMaterial color="#f4f6f7" roughness={0.3} />
        </mesh>
        <mesh position={[(west.minX + innerMaxX) / 2, CORRIDOR_H - 0.53, west.maxZ]}>
          <boxGeometry args={[innerMaxX - west.minX, 0.06, 0.32]} />
          <meshStandardMaterial color={PURPLE} roughness={0.45} />
        </mesh>
        <Sign text="R&D LAB · STUDIO DESAIN" position={[cx, CORRIDOR_H - 0.25, west.maxZ + 0.17]} width={2.6} height={0.34} color={PALETTE.brand} px={120} />
        <pointLight visible={!REALISTIC} position={[cx, 2.3, west.maxZ + 0.8]} intensity={4} distance={6} decay={1.8} color="#ffffff" />
      </group>
    </group>
  );
}

// ---------------------------------------------------------------- Mezzanine over the lobby

/** How far the lobby diorama sits below the floor-2 slab (also used to place live peeked players). */
export const MEZZ_DROP = 3.55;
/**
 * Where live lobby players are drawn relative to their true lobby coordinates. The shift pulls
 * the busy reception/north area of floor 1 into the volume that is actually visible from the
 * balcony (through the void + wall opening, z −12.5..−18 at lobby depth, x inside the opening).
 */
export const PEEK_OFFSET = { x: 5, z: -7.5 } as const;
const GLASS_SMOKE = "#38423e";

function GlassRail({ position, rotation = [0, 0, 0], length }: { position: [number, number, number]; rotation?: [number, number, number]; length: number }) {
  if (REALISTIC) return <Real.GlassRail position={position} rotation={rotation} length={length} />;
  const postCount = Math.max(3, Math.round(length / 2.4) + 1);
  return (
    <group position={position} rotation={rotation}>
      <mesh position={[0, 0.55, 0]}>
        <boxGeometry args={[length, 0.95, 0.03]} />
        <meshStandardMaterial color={GLASS_SMOKE} transparent opacity={0.4} roughness={0.08} metalness={0.3} />
      </mesh>
      <mesh position={[0, 1.05, 0]}>
        <boxGeometry args={[length, 0.05, 0.07]} />
        <meshStandardMaterial color="#20262a" metalness={0.5} roughness={0.3} />
      </mesh>
      {Array.from({ length: postCount }, (_, i) => -length / 2 + 0.05 + (i * (length - 0.1)) / (postCount - 1)).map((x) => (
        <mesh key={x} position={[x, 0.5, 0]}>
          <boxGeometry args={[0.05, 1.0, 0.05]} />
          <meshStandardMaterial color="#20262a" metalness={0.5} roughness={0.3} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Railed opening in the floor-2 slab looking down into a diorama of the lobby below
 * (black marble, charcoal wall, living-wall hedges and the broadcast screen), so guests
 * on the mezzanine can see floor 1 from above.
 */
function MezzanineOverlook() {
  const v = LAB.mezz.void;
  const cx = (v.minX + v.maxX) / 2;
  const w = v.maxX - v.minX;
  const d = v.maxZ - v.minZ;
  const marble = useMemo(() => {
    const t = makeTileTexture("#141618", "#101214", "rgba(233,236,238,0.3)", 2);
    t.repeat.set(3, 1.6);
    return t;
  }, []);
  return (
    <group>
      {/* slab-edge fascia inside the opening */}
      <mesh position={[cx, -0.18, v.maxZ - 0.06]}>
        <boxGeometry args={[w, 0.36, 0.12]} />
        <meshStandardMaterial color="#dde2e5" roughness={0.6} />
      </mesh>
      {[v.minX + 0.06, v.maxX - 0.06].map((x) => (
        <mesh key={x} position={[x, -0.18, (v.minZ + v.maxZ) / 2]}>
          <boxGeometry args={[0.12, 0.36, d]} />
          <meshStandardMaterial color="#dde2e5" roughness={0.6} />
        </mesh>
      ))}
      {/* glass balustrade on the three open sides */}
      <GlassRail position={[cx, 0, v.maxZ + 0.06]} length={w + 0.24} />
      <GlassRail position={[v.minX - 0.06, 0, (v.minZ + v.maxZ) / 2]} rotation={[0, Math.PI / 2, 0]} length={d} />
      <GlassRail position={[v.maxX + 0.06, 0, (v.minZ + v.maxZ) / 2]} rotation={[0, Math.PI / 2, 0]} length={d} />
      {/*
        Lobby diorama. The visible volume is what the camera reaches THROUGH the floor void
        combined with the wall opening: rays clear the slab only inside z −8.4..−11, then keep
        going north and down, so a full-size avatar is only fully visible around z −12.5..−18
        at lobby depth. The diorama (and the live peeked players, shifted by PEEK_OFFSET)
        therefore sits beyond the building line, like a lobby stretching away below the balcony.
      */}
      <group position={[0, -MEZZ_DROP, 0]}>
        {/* marble floor from under the void out into the lobby */}
        <mesh position={[cx, 0.01, -13.55]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[w + 6, 10.5]} />
          <meshStandardMaterial map={REALISTIC ? photoTexture("marble-black", true, [2.3, 1.62]) : marble} roughness={REALISTIC ? 0.12 : 0.22} metalness={0.1} />
        </mesh>
        {/* reception counter replica at the peeked position of the real lobby desk */}
        <group position={[PEEK_OFFSET.x, 0, PEEK_OFFSET.z]}>
          <mesh position={[0, 0.5, -6.85]}>
            <boxGeometry args={[7.6, 1.0, 1.5]} />
            <meshStandardMaterial color="#2e3331" roughness={0.6} />
          </mesh>
          <mesh position={[0, 1.03, -6.85]}>
            <boxGeometry args={[7.8, 0.06, 1.7]} />
            <meshStandardMaterial color="#e9e6da" roughness={0.35} />
          </mesh>
        </group>
        {/* charcoal atrium wall rising past both floors, far behind the opening */}
        <mesh position={[cx, (MEZZ_DROP + WALL_HEIGHT) / 2, -19.0]}>
          <boxGeometry args={[w + 8, MEZZ_DROP + WALL_HEIGHT, 0.14]} />
          {REALISTIC ? <Surface kind="photo-plaster" color="#4b4e4c" roughness={0.85} /> : <meshStandardMaterial color="#2b2d2c" roughness={0.85} />}
        </mesh>
        {/* upper living-wall panels + brand lettering (floor-2 eye level) */}
        {[cx - 3.7, cx + 3.7].map((x) => (
          <group key={x} position={[x, 0, -18.9]}>
            <mesh position={[0, MEZZ_DROP + 1.45, 0]}>
              <boxGeometry args={[2.0, 1.9, 0.12]} />
              <meshStandardMaterial color="#3c5531" roughness={0.95} />
            </mesh>
            <Leaves hedge kind={REALISTIC ? "ovate" : "leaves"} position={[0, MEZZ_DROP + 1.45, 0.06]} radius={[0.95, 0.9, 0.1]} count={REALISTIC ? 190 : 110} size={0.42} seed={5} color={REALISTIC ? "#83976a" : "#8fc070"} />
          </group>
        ))}
        <Sign text="MASH MOSHEM · LOBBY" position={[cx, MEZZ_DROP + 2.85, -18.9]} width={3.4} height={0.42} color="#e9c87a" glow="#b98a2e" px={130} />
        <pointLight position={[cx, MEZZ_DROP + 2.9, -17.2]} intensity={8} distance={11} decay={1.7} color="#fff1dc" />
        {/* lobby-level living walls + broadcast screen on the atrium wall */}
        {[cx - 3.7, cx + 3.7].map((x) => (
          <group key={x} position={[x, 0, -18.86]}>
            <mesh position={[0, 1.5, 0]}>
              <boxGeometry args={[2.0, 2.7, 0.14]} />
              <meshStandardMaterial color="#3c5531" roughness={0.95} />
            </mesh>
            <Leaves hedge kind={REALISTIC ? "ovate" : "leaves"} position={[0, 1.5, 0.07]} radius={[0.95, 1.3, 0.1]} count={REALISTIC ? 260 : 150} size={0.42} seed={8} color={REALISTIC ? "#83976a" : "#8fc070"} />
          </group>
        ))}
        <mesh position={[cx, 1.75, -18.88]}>
          <boxGeometry args={[1.9, 1.1, 0.08]} />
          <meshStandardMaterial color="#101513" roughness={0.5} />
        </mesh>
        <mesh position={[cx, 1.75, -18.83]}>
          <planeGeometry args={[1.7, 0.92]} />
          <meshBasicMaterial color="#9fe0c2" toneMapped={false} />
        </mesh>
        {/* side and south enclosure so nothing bleeds around the diorama */}
        {[-1.7, 10.5].map((x) => (
          <mesh key={x} position={[x, (MEZZ_DROP + WALL_HEIGHT) / 2, -15.0]}>
            <boxGeometry args={[0.14, MEZZ_DROP + WALL_HEIGHT, 8.2]} />
            <meshStandardMaterial color="#23262a" roughness={0.9} />
          </mesh>
        ))}
        <mesh position={[cx, MEZZ_DROP / 2, -6.66]}>
          <boxGeometry args={[w + 4.4, MEZZ_DROP, 0.14]} />
          <meshStandardMaterial color="#23262a" roughness={0.9} />
        </mesh>
        {[cx - 3.2, cx + 3.2].map((x) => (
          <pointLight key={x} position={[x, 2.2, -13.6]} intensity={10} distance={12} decay={1.6} color="#f3f3ec" />
        ))}
      </group>
      {/* walkway accent from the corridor opening to the owner room */}
      <mesh position={[4.25, 0.005, -7.65]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[11.3, 1.3]} />
        <meshStandardMaterial color="#e9edef" roughness={0.35} />
      </mesh>
      {[1.5, 7.5].map((x) => (
        <pointLight key={x} position={[x, 2.9, -7.6]} intensity={3.5} distance={5.5} decay={1.8} color="#fff3df" />
      ))}
      <Sign text="LIHAT LOBBY ⬇" position={[1.6, 0.02, -7.75]} rotation={[-Math.PI / 2, 0, 0]} width={2.1} height={0.3} color={PALETTE.brand} px={120} />
      {/* angled sign at the east end of the walkway pointing into the lab corridor */}
      <Sign
        text="KORIDOR · R&D LAB →"
        position={[9.45, 2.18, -7.75]}
        rotation={[0, -0.85, 0]}
        width={1.9}
        height={0.26}
        color="#3d3d42"
        px={110}
        background="#fbfbfa"
      />
    </group>
  );
}

/**
 * The table's live presentation (shared screen <video> or slide <canvas>) copied onto the meeting
 * room's wall screen, like the room TV in Ghostel. Letterboxed inside the 2.8 × 1.55 m panel.
 */
function StageScreen({ source }: { source: HTMLVideoElement | HTMLCanvasElement }) {
  // Created and disposed in one effect: a disposed VideoTexture stops following its video, and
  // StrictMode's extra mount/unmount would otherwise dispose a memoised texture that is still in use.
  const [texture, setTexture] = useState<THREE.Texture | null>(null);
  useEffect(() => {
    const tex = source instanceof HTMLVideoElement ? new THREE.VideoTexture(source) : new THREE.CanvasTexture(source);
    tex.colorSpace = THREE.SRGBColorSpace;
    setTexture(tex);
    return () => tex.dispose();
  }, [source]);
  const mesh = useRef<THREE.Mesh>(null);
  useFrame(() => {
    if (!texture) return;
    // Slides re-render into the same canvas on page turns; videos update themselves.
    if (!(source instanceof HTMLVideoElement)) texture.needsUpdate = true;
    const w = source instanceof HTMLVideoElement ? source.videoWidth : source.width;
    const h = source instanceof HTMLVideoElement ? source.videoHeight : source.height;
    if (mesh.current && w > 0 && h > 0) {
      const scale = Math.min(2.8 / w, 1.55 / h);
      mesh.current.scale.set(w * scale, h * scale, 1);
    }
  });
  if (!texture) return null;
  return (
    <mesh userData={LIVE} ref={mesh} position={[0, 1.95, 0.06]}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial map={texture} toneMapped={false} />
    </mesh>
  );
}

/**
 * Private meeting room for the owner: the whole north-west block, flush from the west building
 * wall to the balcony opening. Fully enclosed — a roof and a solid south wall keep the interior
 * hidden (like the floor-1 service door) until the guest walks in through the sliding east door;
 * the shell then hides so the follow camera keeps sight of the player.
 */
function OwnerMeetingRoom({ selfPos, stage, unlocked }: { unlocked: boolean; selfPos: RefObject<{ x: number; z: number }>; stage: HTMLVideoElement | HTMLCanvasElement | null }) {
  const m = LAB.mezz;
  const sx = (m.wallSouth.minX + m.wallSouth.maxX) / 2;
  const sw = m.wallSouth.maxX - m.wallSouth.minX;
  const sz = (m.wallSouth.minZ + m.wallSouth.maxZ) / 2;
  const doorZ = (m.wallEast.maxZ + m.wallSouth.minZ) / 2; // centre of the east opening
  const shell = useRef<THREE.Group>(null);
  const north = useRef<THREE.Mesh>(null);
  const south = useRef<THREE.Mesh>(null);
  const open = useRef(0);
  useFrame((_, dt) => {
    const me = selfPos.current;
    const inside = me.x < -1.2 && me.z < -6.9;
    if (shell.current) shell.current.visible = !inside;
    const near = unlocked && Math.hypot(me.x - m.wallEast.maxX, me.z - doorZ) < 2.6;
    open.current += ((near ? 1 : 0) - open.current) * (1 - Math.exp(-Math.min(dt, 0.1) * 6));
    const slide = open.current * 0.62;
    if (north.current) north.current.position.z = doorZ - 0.3 - slide;
    if (south.current) south.current.position.z = doorZ + 0.3 + slide;
  });
  return (
    <group>
      {/* solid east wall */}
      <mesh position={[(m.wallEast.minX + m.wallEast.maxX) / 2, CORRIDOR_H / 2, (m.wallEast.minZ + m.wallEast.maxZ) / 2]}>
        <boxGeometry args={[m.wallEast.maxX - m.wallEast.minX, CORRIDOR_H, m.wallEast.maxZ - m.wallEast.minZ]} />
        <meshStandardMaterial color="#f4f6f7" roughness={0.3} />
      </mesh>
      {/* door header over the east opening */}
      <mesh position={[(m.wallEast.minX + m.wallEast.maxX) / 2, CORRIDOR_H - 0.3, doorZ]}>
        <boxGeometry args={[m.wallEast.maxX - m.wallEast.minX, 0.6, m.wallSouth.minZ - m.wallEast.maxZ]} />
        <meshStandardMaterial color="#f4f6f7" roughness={0.3} />
      </mesh>
      <mesh position={[(m.wallEast.minX + m.wallEast.maxX) / 2, CORRIDOR_H - 0.63, doorZ]}>
        <boxGeometry args={[m.wallEast.maxX - m.wallEast.minX + 0.02, 0.06, m.wallSouth.minZ - m.wallEast.maxZ + 0.02]} />
        <meshStandardMaterial color={PALETTE.gold} metalness={0.6} roughness={0.3} />
      </mesh>
      {/* sliding double door, dark like the floor-1 service door */}
      {[north, south].map((ref, i) => (
        <mesh key={i} userData={LIVE} ref={ref} position={[(m.wallEast.minX + m.wallEast.maxX) / 2, 1.22, doorZ + (i === 0 ? -0.3 : 0.3)]}>
          <boxGeometry args={[0.08, 2.44, 0.59]} />
          <meshStandardMaterial color="#242a29" roughness={0.55} />
        </mesh>
      ))}
      {/* shell: solid south wall + roof; hides while the guest is inside */}
      <group userData={TOGGLED} ref={shell}>
        <mesh position={[sx, CORRIDOR_H / 2, sz]}>
          <boxGeometry args={[sw, CORRIDOR_H, m.wallSouth.maxZ - m.wallSouth.minZ]} />
          <meshStandardMaterial color="#f4f6f7" roughness={0.3} />
        </mesh>
        <mesh position={[sx, 0.03, m.wallSouth.maxZ + 0.015]}>
          <boxGeometry args={[sw, 0.12, 0.03]} />
          <meshStandardMaterial color={PALETTE.gold} metalness={0.6} roughness={0.3} />
        </mesh>
        <mesh position={[(m.wallSouth.minX + m.wallEast.maxX) / 2 - 0.1, CORRIDOR_H + 0.07, (m.wallEast.minZ + m.wallSouth.maxZ) / 2]}>
          <boxGeometry args={[m.wallEast.maxX - m.wallSouth.minX + 0.3, 0.14, m.wallSouth.maxZ - m.wallEast.minZ + 0.2]} />
          <meshStandardMaterial color="#eef1f2" roughness={0.5} />
        </mesh>
        <Sign text="RUANG MEETING OWNER" position={[sx, 2.6, m.wallSouth.maxZ + 0.01]} width={3.1} height={0.32} color={PALETTE.brand} px={120} />
        <Sign text="PRIVATE · KHUSUS OWNER" position={[sx, 0.34, m.wallSouth.maxZ + 0.01]} width={1.9} height={0.2} color={PALETTE.gold} px={110} />
        <Sign text="R&D LAB · LANTAI 2" position={[sx, CORRIDOR_H + 0.16, -7.75]} rotation={[-Math.PI / 2, 0, 0]} width={5} height={0.5} color={PALETTE.brand} px={120} />
      </group>
      {REALISTIC && <Real.OwnerCeiling />}
      {/* interior — only seen once the shell hides */}
      <mesh position={[m.table.x, 0.012, m.table.z]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1.9, 28]} />
        <meshStandardMaterial color="#39413b" roughness={0.95} />
      </mesh>
      <group position={[-4.3, 0, -10.6]}>
        <mesh visible={!REALISTIC} position={[0, 0.38, 0]}>
          <boxGeometry args={[2.8, 0.76, 0.45]} />
          <Surface kind="wood" color="#6f5b44" roughness={0.6} />
        </mesh>
        <Bottle kind="jar" color="#ffffff" position={[-0.8, 0.78, 0]} />
        <Bottle kind="pump" color={PALETTE.mist} position={[0.2, 0.78, 0]} />
        <Bottle kind="dropper" color={PALETTE.accent} position={[0.9, 0.78, 0]} />
      </group>
      {/* presentation screen on the north wall */}
      <group position={[-12.9, 0, -10.86]}>
        <mesh position={[0, 1.95, 0]}>
          <boxGeometry args={[3.0, 1.7, 0.1]} />
          <meshStandardMaterial color="#101513" roughness={0.3} />
        </mesh>
        {stage ? <StageScreen source={stage} /> : <Sign text="MASH MOSHEM" position={[0, 1.95, 0.06]} width={2.4} height={0.5} color="#9fd8cb" px={110} background="#0e1512" />}
      </group>
      {REALISTIC ? (
        <>
          <Real.Planter x={-6.35} z={-7.75} pot="#2c312e" />
          <Real.Planter x={-15.25} z={-10.25} pot="#2c312e" />
        </>
      ) : (
        <>
          <Plant position={[-6.35, 0, -7.75]} scale={0.85} pot="#2c312e" />
          <Plant position={[-15.25, 0, -10.25]} scale={0.9} pot="#2c312e" />
          <pointLight position={[m.table.x, 2.6, m.table.z]} intensity={6} distance={7} decay={1.7} color="#ffe9c9" />
          <pointLight position={[-13.5, 2.5, -9]} intensity={4.5} distance={6} decay={1.7} color="#fff3dc" />
        </>
      )}
    </group>
  );
}

/** Hides something while it would stand between the camera and the guest. */
function OutOfTheWay({ selfPos, when, children }: { selfPos: RefObject<{ x: number; z: number }>; when: (me: { x: number; z: number }) => boolean; children: ReactNode }) {
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    if (group.current) group.current.visible = !when(selfPos.current);
  });
  return <group ref={group} userData={TOGGLED}>{children}</group>;
}

/**
 * Floor 2 — R&D Lab & Studio Desain: formulation and sample benches (west), stability chambers
 * (north wall), the active-ingredient hologram (centre), design studio desks (east), consultation
 * tables (south) and the legal desk (south-east).
 */
export function Lab({ selfPos, meetingStage, ownerAccess }: { ownerAccess: boolean; selfPos: RefObject<{ x: number; z: number }>; meetingStage: HTMLVideoElement | HTMLCanvasElement | null }) {
  return (
    <group>
      {REALISTIC ? <RealShell height={WALL_HEIGHT} wall="#eceeee" floor={<Real.Floor />} ceiling={<Real.Ceiling />} northGap={LAB.mezz.void}><RoomLight selfPos={selfPos} at={[-2, 1.9, 2]} sun={0.75} mirror={0.6} /></RealShell> : <>
      <ambientLight intensity={0.6} color="#f2f7ff" />
      <hemisphereLight args={["#f4f9ff", "#c8d3dc", 0.7]} />
      <KeyLight from={[-6, 12, 8]} intensity={1} color="#ffffff" selfPos={selfPos} />
      <Shell
        floorColors={["#eef2f4", "#e4e9ec", "rgba(150,165,175,0.35)"]}
        wall="#e6ecef"
        accentWall="#dfe7ea"
        repeat={10}
        hole={LAB.mezz.void}
        northGap={{ minX: LAB.mezz.void.minX, maxX: LAB.mezz.void.maxX }}
      /></>}
      {/* clean-zone floor marking under the lab (kept clear of the owner room) */}
      <mesh position={[-9, 0.004, -2.5]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[10, 8]} />
        <Surface kind="epoxy" color="#d7ecef" roughness={0.5} />
      </mesh>
      {/* the realistic camera is low: this bench would hide the guests in the owner's room */}
      <OutOfTheWay selfPos={selfPos} when={(me) => REALISTIC && me.x < -1.2 && me.z < -6.9}>
        <LabBench box={LAB.benches[0]} label="LAB FORMULASI" />
      </OutOfTheWay>
      <LabBench box={LAB.benches[1]} label="LAB SAMPEL" />
      <StabilityChambers />
      <Hologram />
      <DesignDesk box={LAB.designDesks[0]} label="RISET PASAR" mood={["#e6edd6", "#435c10", "#fbbc34"]} />
      <DesignDesk box={LAB.designDesks[1]} label="DESAIN KEMASAN" mood={["#8fae8b", "#f4ead8", "#7a942e"]} />
      <ArrivalCorridor selfPos={selfPos} />
      <MezzanineOverlook />
      <OwnerMeetingRoom selfPos={selfPos} stage={meetingStage} unlocked={ownerAccess} />
      {/* mood board on the studio side of the corridor wall */}
      <group position={[9.88, 0, -3]} rotation={[0, -Math.PI / 2, 0]}>
        <mesh position={[0, 2.2, 0]}>
          <boxGeometry args={[6, 2.6, 0.04]} />
          <meshStandardMaterial color="#f7f3ee" />
        </mesh>
        {["#435c10", "#7a942e", "#fbbc34", "#8fae8b", "#e6edd6", "#27365e", "#f4ead8", "#2f8f8a"].map((c, i) => (
          <mesh key={c} position={[-2.3 + (i % 4) * 1.5, 2.75 - Math.floor(i / 4) * 1.0, 0.03]} rotation={[0, 0, (i % 3) * 0.05 - 0.05]}>
            <planeGeometry args={[1.2, 0.8]} />
            <meshStandardMaterial color={c} />
          </mesh>
        ))}
        <Sign text="MOOD BOARD" position={[0, 3.7, 0.03]} width={2.4} height={0.32} color={PALETTE.brand} px={120} />
      </group>
      {MEETING_TABLES[2].map((t) => (
        <ConsultTable key={t.id} table={t} />
      ))}
      <Sign text="RUANG KONSULTASI" position={[-2, 0.02, 9.3]} rotation={[-Math.PI / 2, 0, 0]} width={4} height={0.5} color={PALETTE.brand} px={120} />
      <LegalDesk />
      {[
        [-15.2, 9.8],
        [15.2, 9.8],
        [15.2, 3.8],
        [9.55, -6.65],
      ].map(([x, z], i) => (
        REALISTIC ? <Real.Planter key={i} x={i === 3 ? 9.35 : x as number} z={z as number} pot="#dedcd4" /> : <Plant key={i} position={[x as number, 0, z as number]} />
      ))}
      {!REALISTIC && [-9, 0, 9].map((x) => [-5, 3].map((z) => <CeilingLamp key={`${x}:${z}`} x={x} z={z} color="#f4f9ff" intensity={6} />))}
    </group>
  );
}
