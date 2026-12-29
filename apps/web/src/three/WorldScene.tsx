import {
  CLIENT_MOVE_HZ,
  FLOOR_LAYOUTS,
  NPCS,
  NPC_SPOTS,
  STROLL_SPEED,
  WALK_SPEED,
  constrainToWorld,
  promptZones,
  stationsOn,
  findSeat,
  type SeatRef,
  type FloorNumber,
  type L,
  type Lang,
  type Layout,
  type Look,
  type PromptZone,
} from "@mmivf/shared";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { memo, Suspense, useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import * as THREE from "three";
import { isHurrying, readMoveVector } from "../input/controls";
import type { Bubble, PeekView, PlayerView, PresenceClient } from "../net/presence";
import { Avatar, type Motion } from "./Avatar";
import { Elevator } from "./Building";
import { Lab, MEZZ_DROP, PEEK_OFFSET } from "./floors/Lab";
import { Lobby } from "./floors/Lobby";
import { Plant } from "./floors/Plant";
import { Rooftop } from "./floors/Rooftop";
import { RealProps } from "./floors/RealProps";
import { setFill, zone } from "./lightmap";
import { REALISTIC } from "./realistic";
import { StaticBatch } from "./StaticBatch";
import { AdaptiveQuality, useQuality } from "./quality";
import { TagProjector, TagRegistry, useTagAnchor } from "./nametags";
import { useI18n } from "../i18n";

const SELF_TAG = "self";
const NPC_TAG = "npc";

const NPC_LOOKS: Record<FloorNumber, Look> = {
  1: { gender: "female", skin: "light", hair: "hijab", outfit: "blazer", accessory: "headset", color: "moss", character: "woman-hijab" },
  2: { gender: "female", skin: "tan", hair: "bun", outfit: "labcoat", accessory: "glasses", color: "olive", character: "woman-lab" },
  3: { gender: "male", skin: "brown", hair: "short", outfit: "uniform", accessory: "hardhat", color: "navy", character: "man-worker" },
  4: { gender: "male", skin: "tan", hair: "curly", outfit: "casual", accessory: "none", color: "sage", character: "man-jacket" },
};

/** Follow camera: height, distance behind the guest, and where it looks (height, metres ahead). */
interface View { height: number; back: number; lookY: number; ahead: number }
function viewFor(floor: FloorNumber, x: number, z: number, portrait: boolean): View {
  // Inside the floor-2 corridor the camera comes down under the ceiling, between the walls.
  if (floor === 2 && x > 10.4 && z < 1.6) return { height: 2.45, back: portrait ? 5.6 : 4.6, lookY: 1.55, ahead: 4 };
  if (REALISTIC) {
    // Over the shoulder and under the ceilings, the way a visitor sees the rooms.
    if (floor === 1 && z < -24.2) return { height: 3.3, back: portrait ? 8 : 6, lookY: 1.7, ahead: 5 };
    if (floor === 1 && z < -11.2) return { height: 2.5, back: portrait ? 5.4 : 4.3, lookY: 1.55, ahead: 4 };
    if (floor === 4) return { height: portrait ? 3.5 : 3.05, back: portrait ? 8.6 : 6.6, lookY: 1.95, ahead: 7 };
    if (floor !== 1) return { height: portrait ? 3.8 : 3.4, back: portrait ? 9 : 6.6, lookY: 1.35, ahead: 4 };
  }
  // Higher and further back on portrait screens so more of the floor fits.
  if (floor === 1) return { height: portrait ? 5.4 : 3.4, back: portrait ? 10 : 6.5, lookY: portrait ? 4 : 3.2, ahead: 8 };
  // The roof is about the view: a lower camera keeps the sky and the city in the picture.
  if (floor === 4) return { height: portrait ? 7.6 : 5.8, back: portrait ? 11 : 9.5, lookY: 2.2, ahead: 7 };
  return { height: portrait ? 12 : 9.5, back: portrait ? 12 : 10.5, lookY: 0.8, ahead: 1 };
}

function lerpAngle(from: number, to: number, t: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return from + d * t;
}

const round2 = (v: number) => Math.round(v * 100) / 100;

export type ScenePrompt = { kind: "elevator" } | { kind: "station"; id: string } | { kind: "seat"; table: string; seat: number };

function LocalPlayer({
  client,
  look,
  tags,
  layout,
  zones,
  onPrompt,
  selfPos,
  floor,
  seat,
}: {
  client: PresenceClient;
  look: Look;
  tags: TagRegistry;
  layout: Layout;
  zones: readonly PromptZone[];
  onPrompt: (prompt: ScenePrompt | null) => void;
  selfPos: RefObject<{ x: number; z: number }>;
  floor: FloorNumber;
  seat: SeatRef | null;
}) {
  const group = useRef<THREE.Group>(null);
  useTagAnchor(tags, SELF_TAG, group);
  const motion = useRef<Motion>({ speed: 0 });
  // Start where the server put us (the welcome arrived before this scene mounted).
  const pos = useRef<{ x: number; z: number }>(null as unknown as { x: number; z: number });
  if (pos.current === null) {
    const snapshot = client.getSnapshot();
    const self = snapshot.players.find((p) => p.id === snapshot.selfId);
    pos.current = self ? { x: self.target.x, z: self.target.z } : layout.spawn();
  }
  const prompt = useRef<PromptZone | null>(null);
  const ry = useRef(Math.PI);
  const sent = useRef({ x: Number.NaN, z: Number.NaN, ry: Number.NaN, at: 0 });
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const lookAt = useRef(new THREE.Vector3(pos.current.x, 0.8, pos.current.z - 1));
  const scratch = useRef(new THREE.Vector3());
  const placedCamera = useRef(false);

  useEffect(() => {
    client.onSelfTeleport = (x, z, r) => {
      pos.current = { x, z };
      if (r !== null) ry.current = r;
    };
    return () => {
      client.onSelfTeleport = null;
    };
  }, [client]);

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const dir = seat ? { x: 0, z: 0 } : readMoveVector();
    // Motion speed is relative to WALK_SPEED; the realistic look strolls unless asked to run.
    const pace = REALISTIC && !isHurrying() ? STROLL_SPEED / WALK_SPEED : 1;
    const mag = Math.min(1, Math.hypot(dir.x, dir.z)) * pace;
    if (mag > 0.05 * pace) {
      pos.current = constrainToWorld({ x: pos.current.x + dir.x * WALK_SPEED * pace * dt, z: pos.current.z + dir.z * WALK_SPEED * pace * dt }, layout);
      ry.current = lerpAngle(ry.current, Math.atan2(dir.x, dir.z), 1 - Math.exp(-dt * 14));
    }
    motion.current.speed += (mag - motion.current.speed) * (1 - Math.exp(-dt * 10));

    let zone: PromptZone | null = null;
    let best = Infinity;
    for (const zn of seat ? [] : zones) {
      const d = Math.hypot(zn.x - pos.current.x, zn.z - pos.current.z);
      if (d < zn.r && d < best) {
        best = d;
        zone = zn;
      }
    }
    if (zone !== prompt.current) {
      prompt.current = zone;
      onPrompt(zone ? (zone.kind === "station" ? { kind: "station", id: zone.id } : zone.kind === "seat" ? { kind: "seat", table: zone.table, seat: zone.seat } : { kind: "elevator" }) : null);
    }

    selfPos.current.x = pos.current.x;
    selfPos.current.z = pos.current.z;
    if (group.current) {
      group.current.position.set(pos.current.x, 0, pos.current.z);
      group.current.rotation.y = ry.current;
    }

    const now = state.clock.elapsedTime;
    const s = sent.current;
    const x = round2(pos.current.x);
    const z = round2(pos.current.z);
    const r = round2(ry.current);
    if (!seat && now - s.at >= 1 / CLIENT_MOVE_HZ && (x !== s.x || z !== s.z || Math.abs(r - s.ry) > 0.05)) {
      client.sendMove(x, z, r);
      sent.current = { x, z, ry: r, at: now };
    }

    const view = viewFor(floor, pos.current.x, pos.current.z, size.width < size.height);
    const k = placedCamera.current ? 1 - Math.exp(-dt * 5) : 1;
    placedCamera.current = true;
    camera.position.x += (pos.current.x - camera.position.x) * k;
    camera.position.y += (view.height - camera.position.y) * k;
    camera.position.z += (pos.current.z + view.back - camera.position.z) * k;
    lookAt.current.lerp(scratch.current.set(pos.current.x, view.lookY, pos.current.z - view.ahead), k);
    camera.lookAt(lookAt.current);
  });

  return (
    <group ref={group} userData={{ tagOffset: seat ? (findSeat(floor, seat)?.table.seatHeight ?? 0.48) - 0.78 * (look.gender === "male" ? 1.04 : 1) : 0 }}>
      <Avatar look={look} motion={motion} seated={seat !== null} seatHeight={seat ? findSeat(floor, seat)?.table.seatHeight : undefined} />
    </group>
  );
}

function RemotePlayer({ player, tags, floor }: { player: PlayerView; tags: TagRegistry; floor: FloorNumber }) {
  const group = useRef<THREE.Group>(null);
  useTagAnchor(tags, player.id, group);
  const motion = useRef<Motion>({ speed: 0 });
  const current = useRef({ x: player.target.x, z: player.target.z, ry: player.target.ry });
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const c = current.current;
    const t = player.target;
    const k = 1 - Math.exp(-dt * 10);
    const dx = (t.x - c.x) * k;
    const dz = (t.z - c.z) * k;
    c.x += dx;
    c.z += dz;
    c.ry = lerpAngle(c.ry, t.ry, k);
    const speed = dt > 0 ? Math.hypot(dx, dz) / dt / WALK_SPEED : 0;
    motion.current.speed += (Math.min(1, speed) - motion.current.speed) * k;
    if (group.current) {
      group.current.position.set(c.x, 0, c.z);
      group.current.rotation.y = c.ry;
    }
  });
  return (
    <group ref={group} position={[player.target.x, 0, player.target.z]} userData={{ tagOffset: player.seat ? (findSeat(floor, player.seat)?.table.seatHeight ?? 0.48) - 0.78 * (player.look.gender === "male" ? 1.04 : 1) : 0 }}>
      <Avatar look={player.look} motion={motion} seated={player.seat !== null} seatHeight={player.seat ? findSeat(floor, player.seat)?.table.seatHeight : undefined} />
    </group>
  );
}

/** Still NPC rendered inside the peeked-lobby diorama (no tag, no dialogue). */
function StaticNpc({ look, position }: { look: Look; position: [number, number, number] }) {
  const motion = useRef<Motion>({ speed: 0 });
  return (
    <group position={position} rotation={[0, Math.PI, 0]}>
      <Avatar look={look} motion={motion} />
    </group>
  );
}

/**
 * Live player of the floor seen through the atrium void: a real lobby guest rendered inside
 * the floor-2 diorama (no nametag). Interpolates exactly like RemotePlayer.
 */
function PeekedPlayer({ player }: { player: PeekView }) {
  const group = useRef<THREE.Group>(null);
  const motion = useRef<Motion>({ speed: 0 });
  const current = useRef({ x: player.target.x, z: player.target.z, ry: player.target.ry });
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const c = current.current;
    const t = player.target;
    const k = 1 - Math.exp(-dt * 10);
    const dx = (t.x - c.x) * k;
    const dz = (t.z - c.z) * k;
    c.x += dx;
    c.z += dz;
    c.ry = lerpAngle(c.ry, t.ry, k);
    const speed = dt > 0 ? Math.hypot(dx, dz) / dt / WALK_SPEED : 0;
    motion.current.speed += (Math.min(1, speed) - motion.current.speed) * k;
    if (group.current) {
      group.current.position.set(c.x, 0, c.z);
      group.current.rotation.y = c.ry;
    }
  });
  return (
    <group ref={group} position={[player.target.x, 0, player.target.z]}>
      <Avatar look={player.look} motion={motion} />
    </group>
  );
}

/** Guide NPC: stands still, turns toward you and talks when you walk up. */
function Guide({ floor, tags, selfPos, onTalk }: { floor: FloorNumber; tags: TagRegistry; selfPos: RefObject<{ x: number; z: number }>; onTalk: (text: L) => void }) {
  const group = useRef<THREE.Group>(null);
  useTagAnchor(tags, NPC_TAG, group);
  const spot = NPC_SPOTS[floor];
  const near = useRef(false);
  const line = useRef(0);
  const last = useRef(-Infinity);
  const motion = useRef<Motion>({ speed: 0 });
  useFrame((_, dt) => {
    // Greets with a wave for as long as the first seconds of its line.
    motion.current.wave = performance.now() - last.current < 2600;
    const me = selfPos.current;
    const g = group.current;
    if (!me || !g) return;
    const d = Math.hypot(me.x - spot.x, me.z - spot.z);
    const target = d < 6 ? Math.atan2(me.x - spot.x, me.z - spot.z) : 0;
    g.rotation.y = lerpAngle(g.rotation.y, target, 1 - Math.exp(-Math.min(dt, 0.1) * 4));
    const isNear = d < 2.8;
    if (isNear && !near.current && performance.now() - last.current > 7000) {
      last.current = performance.now();
      const lines = NPCS[floor].lines;
      onTalk(lines[line.current % lines.length] as L);
      line.current += 1;
    }
    near.current = isNear;
  });
  return (
    <group ref={group} position={[spot.x, 0, spot.z]}>
      <Avatar look={NPC_LOOKS[floor]} motion={motion} />
    </group>
  );
}

/** Pulsing floor ring at every info point; brighter when you stand in it. */
function StationMarkers({ floor, active }: { floor: FloorNumber; active: string | null }) {
  const stations = useMemo(() => stationsOn(floor), [floor]);
  const rings = useRef<(THREE.Mesh | null)[]>([]);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    rings.current.forEach((m, i) => {
      if (!m) return;
      const on = stations[i]?.id === active;
      const s = floor === 1 ? 1 : 1 + Math.sin(t * 2.4 + i) * 0.06;
      m.scale.set(s, s, s);
      (m.material as THREE.MeshBasicMaterial).opacity = floor === 1 ? (on ? 0.75 : 0.12) : on ? 0.85 : 0.4 + Math.sin(t * 2.4 + i) * 0.1;
    });
  });
  return (
    <group>
      {stations.map((s, i) => (
        <group key={s.id} position={[s.x, 0.012, s.z]}>
          <mesh ref={(el) => (rings.current[i] = el)} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={floor === 1 ? [0.12, 0.17, 24] : [0.42, 0.55, 32]} />
            <meshBasicMaterial color={floor === 1 ? "#c0cab7" : floor === 4 ? "#fff1d6" : "#fbbc34"} transparent opacity={0.5} toneMapped={false} depthWrite={false} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[floor === 1 ? 0.035 : 0.16, 16]} />
            <meshBasicMaterial color={floor === 1 ? "#c0cab7" : floor === 4 ? "#fff1d6" : "#fbbc34"} transparent opacity={floor === 1 ? 0.2 : 0.6} toneMapped={false} depthWrite={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/**
 * The floor's architecture and props. Memoised so presence, chat and call updates never re-render
 * the hundreds of static meshes; batched so they cost a few dozen draw calls. `lang` is part of the
 * batch key because translated labels change the static content.
 */
export const Environment = memo(function Environment({ floor, selfPos, lang, meetingStage }: { floor: FloorNumber; selfPos: RefObject<{ x: number; z: number }>; lang: Lang; meetingStage: HTMLVideoElement | HTMLCanvasElement | null }) {
  const baked = floor === 2 ? "lab" : floor === 3 ? "plant" : floor === 1 && REALISTIC ? "lobby" : null;
  // Runs after the batch has decided whether the zone's baked light is usable.
  useEffect(() => setFill(baked), [baked, lang]);
  return (
    <StaticBatch key={`${floor}:${lang}`}>
      <group userData={baked ? zone(baked) : {}}>
        {floor === 1 && <Lobby selfPos={selfPos} />}
        {floor === 2 && <Lab selfPos={selfPos} meetingStage={meetingStage} />}
        {floor === 3 && <Plant selfPos={selfPos} />}
        {floor === 4 && <Rooftop lang={lang} selfPos={selfPos} />}
        <Elevator floor={floor} selfPos={selfPos} />
      </group>
    </StaticBatch>
  );
});

export function WorldScene({
  client,
  floor,
  sceneKey,
  selfId,
  players,
  peek,
  bubbles,
  look,
  name,
  onPrompt,
  activeStation,
  speaking,
  meetingStage,
  paused = false,
}: {
  client: PresenceClient;
  floor: FloorNumber;
  /** Changes on every welcome so the scene and local player remount. */
  sceneKey: number;
  selfId: string | null;
  players: readonly PlayerView[];
  /** Lobby guests shown live in the floor-2 atrium diorama. */
  peek: readonly PeekView[];
  bubbles: ReadonlyMap<string, Bubble>;
  look: Look;
  name: string;
  onPrompt: (prompt: ({ scene: number } & ScenePrompt) | null) => void;
  activeStation: string | null;
  /** Members of our table call who are talking ("self" for us); null when not in a call. */
  speaking: ReadonlySet<string> | null;
  /** The presentation shown on the owner meeting room's screen (only while seated at that table). */
  meetingStage: HTMLVideoElement | HTMLCanvasElement | null;
  /** The full-screen meeting covers the scene: stop rendering it (a big saving on phones). */
  paused?: boolean;
}) {
  const { t, tr, lang } = useI18n();
  const [tags] = useState(() => new TagRegistry());
  const others = players.filter((p) => p.id !== selfId);
  const selfBubble = selfId ? bubbles.get(selfId) : undefined;
  const selfPos = useRef({ x: 0, z: 100 });
  const layout = FLOOR_LAYOUTS[floor];
  const zones = useMemo(() => promptZones(floor), [floor]);
  const npc = NPCS[floor];

  const [npcSay, setNpcSay] = useState<{ id: number; text: string } | null>(null);
  const sayId = useRef(0);
  const say = useCallback(
    (text: L) => {
      const id = ++sayId.current;
      setNpcSay({ id, text: tr(text).replace("{name}", name) });
      window.setTimeout(() => setNpcSay((cur) => (cur?.id === id ? null : cur)), 6500);
    },
    [name, tr],
  );
  useEffect(() => {
    setNpcSay(null);
    // Greet on arrival.
    const timer = window.setTimeout(() => say(npc.lines[0] as L), 900);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sceneKey]);

  const promptForScene = useCallback((p: ScenePrompt | null) => onPrompt(p ? { scene: sceneKey, ...p } : null), [onPrompt, sceneKey]);
  const { dpr } = useQuality();
  const background = floor === 4 ? "#2a1d3a" : floor === 1 ? "#d5d5d1" : "#e9e1d8";

  return (
    <div className="stage">
      <Canvas
        className="stage-canvas"
        dpr={dpr}
        shadows="percentage"
        frameloop={paused ? "never" : "always"}
        camera={{ fov: 50, position: [0, 10, 18], near: 0.1, far: 500 }}
        gl={{ antialias: true, powerPreference: "high-performance", stencil: false }}
        onCreated={({ gl }) => {
          gl.toneMappingExposure = 1.05;
        }}
      >
        <color attach="background" args={[background]} />
        <AdaptiveQuality scene={`${floor}:${sceneKey}`} />
        {floor !== 4 && floor !== 1 && <fog attach="fog" args={[background, 28, 70]} />}
        <group key={sceneKey}>
          <Environment floor={floor} selfPos={selfPos} lang={lang} meetingStage={meetingStage} />
          {REALISTIC && (
            <Suspense fallback={null}>
              <RealProps floor={floor} selfPos={selfPos} />
            </Suspense>
          )}
          <StationMarkers floor={floor} active={activeStation} />
          <LocalPlayer client={client} look={look} tags={tags} layout={layout} zones={zones} onPrompt={promptForScene} selfPos={selfPos} floor={floor} seat={players.find((p) => p.id === selfId)?.seat ?? null} />
          <Guide floor={floor} tags={tags} selfPos={selfPos} onTalk={say} />
        </group>
        {others.map((p) => (
          <RemotePlayer key={p.id} player={p} tags={tags} floor={floor} />
        ))}
        {floor === 2 && (
          <group key={`peek:${sceneKey}`} position={[PEEK_OFFSET.x, -MEZZ_DROP, PEEK_OFFSET.z]}>
            {peek.map((p) => (
              <PeekedPlayer key={p.id} player={p} />
            ))}
            {/* the lobby receptionist, standing at her real spot in the peeked lobby */}
            <StaticNpc look={NPC_LOOKS[1]} position={[NPC_SPOTS[1].x, 0, NPC_SPOTS[1].z]} />
          </group>
        )}
        <TagProjector registry={tags} />
      </Canvas>
      <div className="nametags" aria-label={t("visitorsAria")}>
        <div ref={tags.element(SELF_TAG)} className="tag">
          {selfBubble && (
            <div key={selfBubble.id} className="bubble">
              {selfBubble.text}
            </div>
          )}
          <div className={speaking?.has("self") ? "nametag nametag--self nametag--speaking" : "nametag nametag--self"}>{name}</div>
        </div>
        <div key={`npc:${sceneKey}`} ref={tags.element(NPC_TAG)} className="tag">
          {npcSay && (
            <div key={npcSay.id} className="bubble bubble--npc">
              {npcSay.text}
            </div>
          )}
          <div className="nametag nametag--npc">
            {npc.name} · {tr(npc.role)}
          </div>
        </div>
        {others.map((p) => {
          const bubble = bubbles.get(p.id);
          return (
            <div key={p.id} ref={tags.element(p.id)} className="tag">
              {bubble && (
                <div key={bubble.id} className="bubble">
                  {bubble.text}
                </div>
              )}
              <div className={speaking?.has(p.id) ? "nametag nametag--speaking" : "nametag"}>{p.name}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
