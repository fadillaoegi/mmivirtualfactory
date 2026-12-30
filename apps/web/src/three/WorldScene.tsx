import {
  CLIENT_MOVE_HZ,
  besideSpot,
  layoutFor,
  NPCS,
  NPC_SPOTS,
  STROLL_SPEED,
  WALK_SPEED,
  constrainToWorld,
  promptZones,
  stationsOn,
  findSeat,
  floorInfo,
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
import { CROWD_LAYER, direct } from "./crowd";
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
import { SceneGate } from "./SceneGate";
import { Walker, type TourLeg } from "./walker";
import { TagProjector, TagRegistry, useTagAnchor } from "./nametags";
import { useI18n } from "../i18n";
import { LoadingCover } from "../ui/Loader";
import { ContextWatch } from "../ui/Trouble";

/** The loading cover is opaque by then (styles.css). */
const COVER_MS = 200;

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

/** Easy pace behind the guide in the standard look, relative to WALK_SPEED. */
const TOUR_PACE = 0.65;

const round2 = (v: number) => Math.round(v * 100) / 100;

export type ScenePrompt = { kind: "elevator" } | { kind: "station"; id: string } | { kind: "seat"; table: string; seat: number } | { kind: "door" };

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
  tour,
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
  tour: TourLeg | null;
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
  const walker = useRef(new Walker());
  /** At a tour stop: where the guide stands, to face them while they explain. */
  const listenTo = useRef<{ x: number; z: number } | null>(null);
  const tourNow = useRef(tour);
  tourNow.current = tour;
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
      // A late correction: the route starts over from where the server has us.
      walker.current.stop();
      const leg = tourNow.current;
      if (r === null && leg && Math.hypot(x - leg.goal.x, z - leg.goal.z) > 1) leg.onDisplaced();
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
    let mag = Math.min(1, Math.hypot(dir.x, dir.z)) * pace;
    const follow = walker.current;
    if (mag > 0.05 * pace || tour?.walking || !tour) listenTo.current = null;
    if (!tour?.walking) follow.stop();
    if (tour?.walking && mag > 0.05 * pace) {
      follow.stop();
      tour.onInterrupt();
    } else if (tour?.walking) {
      mag = 0;
      if (follow.id !== tour.id && !follow.start(tour.id, layout, pos.current, tour.goal)) tour.onInterrupt();
      else if (!follow.done) {
        mag = REALISTIC ? pace : TOUR_PACE;
        const heading = follow.step(pos.current, WALK_SPEED * mag * dt);
        if (heading !== null) ry.current = lerpAngle(ry.current, heading, 1 - Math.exp(-dt * 8));
        if (follow.done) {
          // The server checks the lift distance: it must know where we stopped.
          client.sendMove(round2(pos.current.x), round2(pos.current.z), round2(ry.current));
          const guide = besideSpot(tour.goal, layout);
          listenTo.current = guide.x === tour.goal.x && guide.z === tour.goal.z ? null : guide;
          tour.onArrive();
        }
      }
    } else if (mag > 0.05 * pace) {
      pos.current = constrainToWorld({ x: pos.current.x + dir.x * WALK_SPEED * pace * dt, z: pos.current.z + dir.z * WALK_SPEED * pace * dt }, layout);
      ry.current = lerpAngle(ry.current, Math.atan2(dir.x, dir.z), 1 - Math.exp(-dt * 14));
    }
    const guide = listenTo.current;
    if (guide && !seat) ry.current = lerpAngle(ry.current, Math.atan2(guide.x - pos.current.x, guide.z - pos.current.z), 1 - Math.exp(-dt * 4));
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
      onPrompt(zone ? (zone.kind === "station" ? { kind: "station", id: zone.id } : zone.kind === "seat" ? { kind: "seat", table: zone.table, seat: zone.seat } : { kind: zone.kind }) : null);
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
    // The clock starts over whenever the scene rests (a meeting, a lift ride).
    if (!seat && (now < s.at || now - s.at >= 1 / CLIENT_MOVE_HZ) && (x !== s.x || z !== s.z || Math.abs(r - s.ry) > 0.05)) {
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
      <Avatar look={look} motion={motion} seated={seat !== null} seatHeight={seat ? findSeat(floor, seat)?.table.seatHeight : undefined} fine />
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

const HOME = "home";

/**
 * Guide NPC: stands at their post, turns toward you and talks when you walk up. On a guided tour they
 * lead the way, wait when you fall behind, and walk back to their post afterwards.
 */
function Guide({ floor, tags, selfPos, layout, tour, onTalk }: { layout: Layout; tour: TourLeg | null; floor: FloorNumber; tags: TagRegistry; selfPos: RefObject<{ x: number; z: number }>; onTalk: (text: L) => void }) {
  const group = useRef<THREE.Group>(null);
  useTagAnchor(tags, NPC_TAG, group);
  const spot = NPC_SPOTS[floor];
  const at = useRef({ x: spot.x, z: spot.z });
  const walker = useRef(new Walker());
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
    const step = Math.min(dt, 0.1);
    const walk = walker.current;
    const here = at.current;
    const away = here.x !== spot.x || here.z !== spot.z;
    if (tour && walk.id !== tour.id) walk.start(tour.id, layout, here, besideSpot(tour.goal, layout));
    if (!tour && walk.id !== HOME && (away || walk.id !== null)) walk.start(HOME, layout, here, spot, spot);
    const d = Math.hypot(me.x - here.x, me.z - here.z);
    // Wait for a guest who is further from the goal and out of reach.
    const ahead = tour ? Math.hypot(me.x - tour.goal.x, me.z - tour.goal.z) - Math.hypot(here.x - tour.goal.x, here.z - tour.goal.z) : 0;
    const waits = tour !== null && d > 3.2 && ahead > 1.5;
    const pace = walk.done || waits ? 0 : Math.min(1, (REALISTIC ? STROLL_SPEED / WALK_SPEED : TOUR_PACE) * 1.12 * (isHurrying() ? 1.9 : 1));
    const heading = pace > 0 ? walk.step(here, WALK_SPEED * pace * step) : null;
    motion.current.speed += (pace - motion.current.speed) * (1 - Math.exp(-step * 8));
    g.position.set(here.x, 0, here.z);
    const target = heading ?? (d < 6 ? Math.atan2(me.x - here.x, me.z - here.z) : 0);
    g.rotation.y = lerpAngle(g.rotation.y, target, 1 - Math.exp(-step * (heading === null ? 4 : 8)));
    const isNear = !tour && walk.done && d < 2.8;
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
export const Environment = memo(function Environment({ floor, selfPos, lang, meetingStage, ownerAccess = false }: { floor: FloorNumber; selfPos: RefObject<{ x: number; z: number }>; lang: Lang; meetingStage: HTMLVideoElement | HTMLCanvasElement | null; ownerAccess?: boolean }) {
  const baked = floor === 2 ? "lab" : floor === 3 ? "plant" : floor === 1 && REALISTIC ? "lobby" : null;
  // Runs after the batch has decided whether the zone's baked light is usable.
  useEffect(() => setFill(baked), [baked, lang]);
  return (
    <StaticBatch key={`${floor}:${lang}`}>
      <group userData={baked ? zone(baked) : {}}>
        {floor === 1 && <Lobby selfPos={selfPos} />}
        {floor === 2 && <Lab selfPos={selfPos} meetingStage={meetingStage} ownerAccess={ownerAccess} />}
        {floor === 3 && <Plant selfPos={selfPos} />}
        {floor === 4 && <Rooftop lang={lang} selfPos={selfPos} />}
        <Elevator floor={floor} selfPos={selfPos} />
      </group>
    </StaticBatch>
  );
});

/** Decides who gets full detail when many people share the room. */
function CrowdDirector() {
  const camera = useThree((s) => s.camera);
  useEffect(() => camera.layers.enable(CROWD_LAYER), [camera]);
  useFrame((state) => direct(state.camera, state.clock.elapsedTime));
  return null;
}

export function WorldScene({
  client,
  floor: floorNow,
  sceneKey: keyNow,
  travelling,
  selfId,
  players: playersNow,
  peek: peekNow,
  bubbles,
  look,
  name,
  onPrompt,
  activeStation,
  speaking,
  meetingStage,
  paused = false,
  ownerAccess,
  tour,
}: {
  client: PresenceClient;
  floor: FloorNumber;
  /** Changes on every welcome so the scene and local player remount. */
  sceneKey: number;
  /** The floor the lift is on its way to. */
  travelling: FloorNumber | null;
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
  /** The owner's room opens for this guest. */
  ownerAccess: boolean;
  /** Where the guided tour goes next; null when exploring alone. */
  tour: TourLeg | null;
}) {
  /** Raised to start over with a new Canvas. */
  const [canvas, setCanvas] = useState(0);
  const { t, tr, lang } = useI18n();
  const [tags] = useState(() => new TagRegistry());

  // A new floor is swapped in and prepared behind the loading cover: building it stalls the page for a
  // moment, and until the cover is painted the old picture stays (standing still, with its own guests).
  const [shown, setShown] = useState({ key: keyNow, floor: floorNow });
  const [readyFor, setReadyFor] = useState<string | null>(null);
  const swapping = shown.key !== keyNow;
  const gate = `${shown.key}:${canvas}`;
  const ready = !swapping && readyFor === gate;
  const { key: sceneKey, floor } = shown;
  const held = useRef({ players: playersNow, peek: peekNow });
  if (!swapping) held.current = { players: playersNow, peek: peekNow };
  const { players, peek } = held.current;
  useEffect(() => {
    if (!swapping) return;
    const timer = window.setTimeout(() => setShown({ key: keyNow, floor: floorNow }), COVER_MS);
    return () => window.clearTimeout(timer);
  }, [swapping, keyNow, floorNow]);
  /** The floor last seen, to say where the guest is going. */
  const [seen, setSeen] = useState<FloorNumber | null>(null);
  useEffect(() => {
    if (ready) setSeen(floor);
  }, [ready, floor]);
  const covered = !ready || travelling !== null;
  const bound = floorInfo(travelling ?? floorNow);
  const words = seen === null ? t("openingDoors") : seen === bound.floor ? t("reconnecting") : t("goingTo").replace("{floor}", `${bound.label === "R" ? t("rooftop") : `${t("floorWord")} ${bound.label}`} · ${tr(bound.name)}`);
  // While the cover fades away its text stays.
  const label = useRef(words);
  if (covered) label.current = words;
  const others = players.filter((p) => p.id !== selfId);
  const selfBubble = selfId ? bubbles.get(selfId) : undefined;
  const selfPos = useRef({ x: 0, z: 100 });
  const layout = layoutFor(floor, ownerAccess);
  const zones = useMemo(() => promptZones(floor, ownerAccess), [floor, ownerAccess]);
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
    if (!ready) return;
    // Greet on arrival.
    const timer = window.setTimeout(() => say(npc.lines[0] as L), 900);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const promptForScene = useCallback((p: ScenePrompt | null) => onPrompt(p ? { scene: sceneKey, ...p } : null), [onPrompt, sceneKey]);
  const { dpr } = useQuality();
  const background = floor === 4 ? "#2a1d3a" : floor === 1 ? "#d5d5d1" : "#e9e1d8";

  return (
    <>
    <div className="stage">
      <Canvas
        key={canvas}
        className="stage-canvas"
        dpr={dpr}
        shadows="percentage"
        frameloop={paused || !ready ? "never" : "always"}
        camera={{ fov: 50, position: [0, 10, 18], near: 0.1, far: 500 }}
        gl={{ antialias: true, powerPreference: "high-performance", stencil: false }}
        onCreated={({ gl }) => {
          gl.toneMappingExposure = 1.05;
        }}
      >
        <color attach="background" args={[background]} />
        <ContextWatch hidden={paused} onRestored={() => setCanvas((n) => n + 1)} />
        <CrowdDirector />
        <AdaptiveQuality scene={`${floor}:${sceneKey}`} />
        {floor !== 4 && floor !== 1 && <fog attach="fog" args={[background, 28, 70]} />}
        <group key={sceneKey}>
          <Environment floor={floor} selfPos={selfPos} lang={lang} meetingStage={meetingStage} ownerAccess={ownerAccess} />
          {REALISTIC && (
            <Suspense fallback={null}>
              <RealProps floor={floor} selfPos={selfPos} />
            </Suspense>
          )}
          <StationMarkers floor={floor} active={activeStation} />
          <LocalPlayer client={client} look={look} tags={tags} layout={layout} zones={zones} onPrompt={promptForScene} selfPos={selfPos} floor={floor} seat={players.find((p) => p.id === selfId)?.seat ?? null} tour={tour} />
          <Guide floor={floor} tags={tags} selfPos={selfPos} layout={layout} tour={tour} onTalk={say} />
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
        {!swapping && <SceneGate key={gate} onReady={() => setReadyFor(gate)} />}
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
      {/* Outside the stage, so it also covers the buttons and the chat. */}
      <LoadingCover show={covered} label={label.current} />
    </>
  );
}
