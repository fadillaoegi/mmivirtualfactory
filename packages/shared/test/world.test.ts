import { describe, expect, it } from "vitest";
import {
  ANNEX,
  FLOOR_LAYOUTS,
  FLOOR_NUMBERS,
  NPC_SPOTS,
  PLAYER_RADIUS,
  PRODUCT_CATEGORIES,
  LOBBY,
  ROOF,
  ROOF_PLANTS,
  STATIONS,
  constrainToWorld,
  elevatorArrival,
  elevatorZone,
  entranceSpawn,
  initialMoveState,
  normalizeAngle,
  resolveMove,
  type Layout,
  type Vec2,
} from "../src/index";

const free = (p: Vec2, layout: Layout) => {
  const q = constrainToWorld(p, layout);
  return Math.hypot(q.x - p.x, q.z - p.z) < 1e-6;
};

describe("floor layouts", () => {
  it("has one information point per product category and one plant per planter", () => {
    expect(LOBBY.productPoints.length).toBe(PRODUCT_CATEGORIES.length);
    expect(ROOF.planters.length).toBe(ROOF_PLANTS.length);
  });

  it("puts every info point on walkable floor", () => {
    for (const s of STATIONS) {
      expect(free({ x: s.x, z: s.z }, FLOOR_LAYOUTS[s.floor]), `${s.id} on floor ${s.floor}`).toBe(true);
    }
  });

  it("keeps the elevator zone and arrival spots free on every floor", () => {
    for (const f of FLOOR_NUMBERS) {
      expect(free(elevatorZone(f), FLOOR_LAYOUTS[f])).toBe(true);
      for (const t of [0, 0.5, 0.999]) expect(free(elevatorArrival(f, () => t), FLOOR_LAYOUTS[f])).toBe(true);
    }
  });

  it("spawns new guests at the lobby entrance, clear of furniture", () => {
    for (const t of [0, 0.3, 0.7, 0.999]) expect(free(entranceSpawn(() => t), FLOOR_LAYOUTS[1])).toBe(true);
  });

  it("does not let guests walk through NPC guides", () => {
    for (const f of FLOOR_NUMBERS) {
      const q = constrainToWorld(NPC_SPOTS[f], FLOOR_LAYOUTS[f]);
      expect(Math.hypot(q.x - NPC_SPOTS[f].x, q.z - NPC_SPOTS[f].z)).toBeGreaterThan(PLAYER_RADIUS);
    }
  });

  it("uses unique station ids", () => {
    expect(new Set(STATIONS.map((s) => s.id)).size).toBe(STATIONS.length);
  });
});

describe("movement authority", () => {
  const lobby = FLOOR_LAYOUTS[1];

  it("limits how far one move can go", () => {
    const r = resolveMove(initialMoveState({ x: 0, z: 8 }), { x: 0, z: -100 }, 0, lobby);
    expect(r.corrected).toBe(true);
    expect(Math.hypot(r.pos.x, r.pos.z - 8)).toBeLessThanOrEqual(2.5 + 1e-6);
  });

  it("keeps players inside the walls", () => {
    const r = resolveMove({ pos: { x: 15, z: 5 }, budget: 2.5 }, { x: 17, z: 5 }, 0.1, lobby);
    expect(r.pos.x).toBeLessThanOrEqual(16 - PLAYER_RADIUS + 1e-9);
  });

  it("rejects non-finite targets", () => {
    const r = resolveMove(initialMoveState({ x: 0, z: 8 }), { x: Number.NaN, z: 0 }, 0.1, lobby);
    expect(r.pos).toEqual({ x: 0, z: 8 });
  });

  it("keeps the lobby bench, reception, rooms and seating solid", () => {
    for (const b of [LOBBY.bench, LOBBY.reception, LOBBY.westRooms]) {
      const p = { x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2 };
      expect(free(p, lobby)).toBe(false);
      expect(free(constrainToWorld(p, lobby), lobby)).toBe(true);
    }
    for (const t of LOBBY.tables) {
      const q = constrainToWorld(t, lobby);
      expect(Math.hypot(q.x - t.x, q.z - t.z)).toBeGreaterThanOrEqual(LOBBY.seatingRadius + PLAYER_RADIUS - 1e-6);
    }
  });

  it("opens the lobby service door into the corridor and warehouse, but keeps the wall solid", () => {
    // Walkable path: door gap → corridor middle → warehouse aisle.
    expect(free({ x: 7, z: -11.25 }, lobby)).toBe(true);
    expect(free({ x: 7, z: -17 }, lobby)).toBe(true);
    expect(free({ x: 12, z: -28.5 }, lobby)).toBe(true);
    // The north wall away from the door still blocks.
    const atWall = constrainToWorld({ x: 0, z: -11.25 }, lobby);
    expect(atWall.z).toBeGreaterThan(-10.7);
    // The masses beside the corridor are solid; a point inside pops back into the corridor.
    const side = constrainToWorld({ x: 5.0, z: -17 }, lobby);
    expect(side.x).toBeGreaterThanOrEqual(ANNEX.corridor.minX + PLAYER_RADIUS - 1e-6);
    // Warehouse racking is solid.
    const rack = ANNEX.racks[0] as { minX: number; maxX: number; minZ: number; maxZ: number };
    expect(free({ x: (rack.minX + rack.maxX) / 2, z: (rack.minZ + rack.maxZ) / 2 }, lobby)).toBe(false);
  });

  it("normalises angles", () => {
    expect(normalizeAngle(Math.PI * 3)).toBeCloseTo(Math.PI);
    expect(normalizeAngle(Number.POSITIVE_INFINITY)).toBe(0);
  });
});
