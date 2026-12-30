import { l, type L } from "./i18n";

/**
 * Geometry of the four floors (world units ≈ metres, north is −z). The server uses these to validate
 * movement and the web client builds its 3D scenes on the same numbers, so they can never disagree.
 */

export interface Vec2 {
  x: number;
  z: number;
}

export interface Bounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export type Obstacle =
  | { kind: "circle"; label: string; x: number; z: number; r: number }
  | { kind: "box"; label: string; minX: number; maxX: number; minZ: number; maxZ: number };

export type Box = { minX: number; maxX: number; minZ: number; maxZ: number };

export const PLAYER_RADIUS = 0.4;

export type FloorNumber = 1 | 2 | 3 | 4;
export const FLOOR_NUMBERS: readonly FloorNumber[] = [1, 2, 3, 4];

export function isFloorNumber(value: unknown): value is FloorNumber {
  return value === 1 || value === 2 || value === 3 || value === 4;
}

export interface FloorInfo {
  floor: FloorNumber;
  /** Short label on the elevator button ("1", "2", "3", "R"). */
  label: string;
  name: L;
  tagline: L;
}

export const FLOORS: readonly FloorInfo[] = [
  {
    floor: 1,
    label: "1",
    name: l("Lobby & Showroom", "Lobby & Showroom"),
    tagline: l("Lobby marmer hitam, taman vertikal dan ruang tunggu.", "Black marble lobby, living wall and visitor lounge."),
  },
  {
    floor: 2,
    label: "2",
    name: l("R&D Lab & Studio Desain", "R&D Lab & Design Studio"),
    tagline: l("Formulasi, uji stabilitas, desain kemasan dan legalitas.", "Formulation, stability testing, packaging design and legal."),
  },
  {
    floor: 3,
    label: "3",
    name: l("Produksi & Quality Control", "Production & Quality Control"),
    tagline: l("Mixing, filling line, QC dan gudang.", "Mixing, the filling line, QC and the warehouse."),
  },
  {
    floor: 4,
    label: "R",
    name: l("Rooftop Garden", "Rooftop Garden"),
    tagline: l("Taman bahan alami, lounge dan pemandangan kota.", "A garden of natural ingredients, a lounge and the city view."),
  },
];

export function floorInfo(floor: FloorNumber): FloorInfo {
  return FLOORS.find((f) => f.floor === floor) as FloorInfo;
}

/** Every floor has the same footprint, like a real building. */
export const FLOOR_BOUNDS: Bounds = { minX: -16, maxX: 16, minZ: -11, maxZ: 11 };

/** Elevator door on floors 3 and 4 (north wall). The lobby entrance is under the west mezzanine. */
export const ELEVATOR_DOOR: Vec2 = { x: 12, z: -11 };
export const ELEVATOR_WIDTH = 2.6;

const jitter = (rng: () => number, span: number) => (rng() - 0.5) * span;

export function elevatorArrival(floor: FloorNumber, rng: () => number = Math.random): Vec2 {
  const door = elevatorDoor(floor);
  return { x: door.x + jitter(rng, floor === 1 ? 0.6 : 1.2), z: door.z + 1.7 };
}

/** New guests walk in through the glass front doors of the lobby (south wall). */
export function entranceSpawn(rng: () => number = Math.random): Vec2 {
  return { x: jitter(rng, 5), z: 8.6 + rng() * 1.2 };
}

const circle = (label: string, x: number, z: number, r: number): Obstacle => ({ kind: "circle", label, x, z, r });
const box = (label: string, b: Box): Obstacle => ({ kind: "box", label, ...b });

// ---------------------------------------------------------------- Floor 1: Lobby & Showroom
export const LOBBY = {
  height: 12.6,
  elevator: { x: -8.85, z: -5.82, width: 1.14, height: 3.16 },
  reception: { minX: -3.8, maxX: 3.8, minZ: -7.6, maxZ: -6.1 } satisfies Box,
  bench: { minX: -4.2, maxX: 2.1, minZ: -3.5, maxZ: -2.6 } satisfies Box,
  westRooms: { minX: -15.6, maxX: -7.4, minZ: -11, maxZ: -5.9 } satisfies Box,
  /** Whole seating clusters include the table and its four chairs. */
  tables: [
    { x: -10.7, z: 1.2 },
    { x: -10.7, z: 7.0 },
    { x: 10.7, z: 1.2 },
    { x: 10.7, z: 7.0 },
  ] as const satisfies readonly Vec2[],
  seatingRadius: 2.45,
  planters: [
    { x: -6.1, z: -7.1, r: 0.42 },
    { x: 14.2, z: -8.9, r: 0.42 },
  ] as const,
  plantedColumns: [
    { minX: -15.85, maxX: -14.05, minZ: -6.9, maxZ: -6.2 },
    { minX: 14.05, maxX: 15.85, minZ: -6.9, maxZ: -6.2 },
  ] as const satisfies readonly Box[],
  corridorPost: { minX: 5.19, maxX: 5.57, minZ: -11, maxZ: -8.95 } satisfies Box,
  /** Discreet information points along the side walls, ordered by product category. */
  productPoints: [
    { x: -14.8, z: -2.5 },
    { x: -14.8, z: 1.0 },
    { x: -14.8, z: 4.5 },
    { x: -14.8, z: 8.0 },
    { x: 14.8, z: -2.5 },
    { x: 14.8, z: 1.0 },
    { x: 14.8, z: 4.5 },
    { x: 14.8, z: 8.0 },
  ] as const satisfies readonly Vec2[],
} as const;

/** Shared by door rendering, prompts, server reach checks and destination spawns. */
export function elevatorDoor(floor: FloorNumber): Vec2 {
  return floor === 1 ? LOBBY.elevator : ELEVATOR_DOOR;
}

// ------------------------------------------------- Floor 1 annex: service corridor & warehouse
/**
 * Back of house behind the lobby's north wall: the double service door beside the Alur Maklon
 * station opens into a corridor lined with room doors (rooms to be furnished later) that ends in
 * the warehouse (gudang).
 */
export const ANNEX = {
  /** Walkable gap in the lobby north wall where the double door sits (matches the rendered frame). */
  door: { minX: 6.05, maxX: 7.95 },
  corridor: { minX: 5.6, maxX: 8.4, minZ: -23.3, maxZ: -11 } satisfies Box,
  corridorHeight: 3.6,
  /** Decorative room doors along the corridor walls; side −1 = west wall, 1 = east wall. */
  roomDoors: [
    { side: -1, z: -13.6 },
    { side: -1, z: -16.6 },
    { side: -1, z: -19.6 },
    { side: 1, z: -15.1 },
    { side: 1, z: -18.1 },
    { side: 1, z: -21.1 },
  ] as const,
  gudang: { minX: -2, maxX: 15, minZ: -34, maxZ: -23.3 } satisfies Box,
  gudangHeight: 7,
  /** Racking runs north–south so the follow camera looks straight down the aisles. */
  racks: [
    { minX: -0.5, maxX: 0.5, minZ: -33.2, maxZ: -26.2 },
    { minX: 4.3, maxX: 5.3, minZ: -33.2, maxZ: -26.2 },
    { minX: 9.1, maxX: 10.1, minZ: -33.2, maxZ: -26.2 },
  ] as const satisfies readonly Box[],
  crates: { minX: 11.9, maxX: 14.6, minZ: -33.6, maxZ: -30.6 } satisfies Box,
  pallets: { minX: -1.8, maxX: 0.6, minZ: -24.9, maxZ: -23.4 } satisfies Box,
  forklift: { x: 12.6, z: -25.6, r: 1.0 },
} as const;

/** Floor 1 walkable envelope: the lobby plus the service corridor and warehouse to the north. */
export const LOBBY_BOUNDS: Bounds = { minX: -16, maxX: 16, minZ: -34, maxZ: 11 };

// ---------------------------------------------------------------- Floor 2: R&D Lab & Studio Desain
export const LAB = {
  seatingRadius: 1.8,
  benches: [
    { minX: -13, maxX: -5, minZ: -6.6, maxZ: -5.4 },
    { minX: -13, maxX: -5, minZ: -1.6, maxZ: -0.4 },
  ] as const satisfies readonly Box[],
  /** Stability chambers line the west wall (the north-west block is now the owner's room). */
  stability: { minX: -16, maxX: -14.9, minZ: -6.3, maxZ: -0.7 } satisfies Box,
  hologram: { x: 0, z: -3, r: 1.1 },
  designDesks: [
    { minX: 4, maxX: 9, minZ: -6.6, maxZ: -5.4 },
    { minX: 4, maxX: 9, minZ: -1.6, maxZ: -0.4 },
  ] as const satisfies readonly Box[],
  consultTables: [
    { x: -8, z: 6 },
    { x: -2, z: 6 },
    { x: 4, z: 6 },
  ] as const satisfies readonly Vec2[],
  legalDesk: { minX: 9, maxX: 14, minZ: 5.4, maxZ: 6.6 } satisfies Box,
  /** Corridor along the east side (mezzanine opening → lab doorway), from the user's reference photo. */
  corridor: {
    /** Inner wall between the corridor and the studio, north of the mezzanine opening. */
    westWallNorth: { minX: 9.9, maxX: 10.35, minZ: -11, maxZ: -8.3 } satisfies Box,
    /** Inner wall south of the mezzanine opening down to the lab doorway. */
    westWallSouth: { minX: 9.9, maxX: 10.35, minZ: -7.1, maxZ: 1.2 } satisfies Box,
    /** Solid block up to the building's east wall; its west face carries the mural and showcases. */
    eastBlock: { minX: 13.65, maxX: 16, minZ: -11, maxZ: 2.4 } satisfies Box,
    /** Yellow peg-board feature wrapping the corner beside the lift. */
    pegStub: { minX: 10.35, maxX: 10.85, minZ: -8.66, maxZ: -8.38 } satisfies Box,
  },
  /**
   * Mezzanine over the lobby: a railed floor opening looking down into floor 1, reached through
   * the corridor opening beside the lift, plus the owner's meeting room on the west side.
   */
  mezz: {
    /**
     * Rooftop-style balcony edge: a wide floor opening with a long glass railing along the
     * mezzanine's north side; guests stand at the rail and look down into the lobby.
     */
    void: { minX: -0.6, maxX: 9.4, minZ: -11, maxZ: -8.4 } satisfies Box,
    /**
     * The owner's room now spans the whole north-west block, flush from the west building wall to
     * the balcony opening. Enclosed (roof + solid walls); entered through the east sliding door.
     */
    wallSouth: { minX: -16, maxX: -1.4, minZ: -7.2, maxZ: -6.9 } satisfies Box,
    /** East wall; the door opening is the gap between this and the south wall (z -8.4..-7.2). */
    wallEast: { minX: -1.7, maxX: -1.4, minZ: -11, maxZ: -8.4 } satisfies Box,
    /** The sliding door in the east opening: solid for guests without access to the room. */
    door: { minX: -1.7, maxX: -1.4, minZ: -8.4, maxZ: -7.2 } satisfies Box,
    /** Owner meeting table centre (seats come from tables.ts). */
    table: { x: -8.7, z: -9.05 },
  },
} as const;

// ---------------------------------------------------------------- Floor 3: Produksi & QC
export const PLANT = {
  tanks: [
    { x: -13, z: -7 },
    { x: -9, z: -7 },
    { x: -5, z: -7 },
  ] as const satisfies readonly Vec2[],
  tankRadius: 1.4,
  conveyor: { minX: -12, maxX: 6, minZ: -0.6, maxZ: 0.6 } satisfies Box,
  packing: { minX: 9, maxX: 15, minZ: -1, maxZ: 1 } satisfies Box,
  qcBench: { minX: 2, maxX: 8, minZ: -7.6, maxZ: -6.4 } satisfies Box,
  racks: [
    { minX: -14, maxX: -8, minZ: 7.5, maxZ: 8.7 },
    { minX: -5, maxX: 1, minZ: 7.5, maxZ: 8.7 },
  ] as const satisfies readonly Box[],
  forklift: { x: 6, z: 7, r: 1.0 },
} as const;

// ---------------------------------------------------------------- Floor 4: Rooftop Garden
export const ROOF = {
  seatingRadius: 1.45,
  /** Botanical planters (order matches ROOF_PLANTS). */
  planters: [
    { minX: -15, maxX: -12.5, minZ: -9, maxZ: -5 },
    { minX: -15, maxX: -12.5, minZ: -3, maxZ: 1 },
    { minX: -15, maxX: -12.5, minZ: 3, maxZ: 7 },
    { minX: -8, maxX: -4, minZ: -10.5, maxZ: -8.8 },
    { minX: -1, maxX: 3, minZ: -10.5, maxZ: -8.8 },
  ] as const satisfies readonly Box[],
  fountain: { x: 0, z: 0, r: 1.5 },
  loungeTables: [
    { x: 6, z: 3 },
    { x: 10, z: 3 },
    { x: 6, z: 7 },
    { x: 10, z: 7 },
  ] as const satisfies readonly Vec2[],
} as const;

/** NPC guides stand still and are solid. */
export const NPC_SPOTS: Record<FloorNumber, Vec2> = {
  1: { x: -5.1, z: -5.3 },
  2: { x: -3, z: -4.2 },
  3: { x: -1, z: -3.4 },
  4: { x: 3.6, z: 1.6 },
};
export const NPC_RADIUS = 0.45;

/** Walkable area, obstacles and spawn rule of one floor. */
export interface Layout {
  bounds: Bounds;
  obstacles: readonly Obstacle[];
  spawn: (rng?: () => number) => Vec2;
}

/** Table inside the owner's room; only guests with access may sit there. */
export const OWNER_TABLE_ID = "owner";

/** True anywhere inside the owner's room, behind its walls and door. */
export function inOwnerRoom(floor: FloorNumber, p: Vec2): boolean {
  return floor === 2 && p.x < LAB.mezz.door.minX && p.z < LAB.mezz.wallSouth.minZ;
}

const npc = (floor: FloorNumber) => circle("npc", NPC_SPOTS[floor].x, NPC_SPOTS[floor].z, NPC_RADIUS);

export const FLOOR_LAYOUTS: Record<FloorNumber, Layout> = {
  1: {
    bounds: LOBBY_BOUNDS,
    spawn: entranceSpawn,
    obstacles: [
      box("reception", LOBBY.reception),
      box("bench", LOBBY.bench),
      box("west-rooms", LOBBY.westRooms),
      ...LOBBY.tables.map((t) => circle("seating", t.x, t.z, LOBBY.seatingRadius)),
      ...LOBBY.planters.map((p) => circle("planter", p.x, p.z, p.r)),
      ...LOBBY.plantedColumns.map((p) => box("planted-column", p)),
      box("corridor-post", LOBBY.corridorPost),
      // North wall with the service-door gap, then the solid masses flanking the annex corridor.
      box("north-wall-west", { minX: LOBBY_BOUNDS.minX, maxX: ANNEX.door.minX, minZ: -11.5, maxZ: -11 }),
      box("north-wall-east", { minX: ANNEX.door.maxX, maxX: LOBBY_BOUNDS.maxX, minZ: -11.5, maxZ: -11 }),
      box("annex-west-mass", { minX: LOBBY_BOUNDS.minX, maxX: ANNEX.corridor.minX, minZ: ANNEX.gudang.maxZ, maxZ: -11 }),
      box("annex-east-mass", { minX: ANNEX.corridor.maxX, maxX: LOBBY_BOUNDS.maxX, minZ: ANNEX.gudang.maxZ, maxZ: -11 }),
      box("gudang-west-wall", { minX: LOBBY_BOUNDS.minX, maxX: ANNEX.gudang.minX, minZ: LOBBY_BOUNDS.minZ, maxZ: ANNEX.gudang.maxZ }),
      box("gudang-east-wall", { minX: ANNEX.gudang.maxX, maxX: LOBBY_BOUNDS.maxX, minZ: LOBBY_BOUNDS.minZ, maxZ: ANNEX.gudang.maxZ }),
      ...ANNEX.racks.map((r) => box("gudang-rack", r)),
      box("gudang-crates", ANNEX.crates),
      box("gudang-pallets", ANNEX.pallets),
      circle("gudang-forklift", ANNEX.forklift.x, ANNEX.forklift.z, ANNEX.forklift.r),
      npc(1),
    ],
  },
  2: {
    bounds: FLOOR_BOUNDS,
    spawn: (rng) => elevatorArrival(2, rng),
    obstacles: [
      ...LAB.benches.map((b) => box("lab-bench", b)),
      box("stability-chamber", LAB.stability),
      circle("hologram", LAB.hologram.x, LAB.hologram.z, LAB.hologram.r),
      ...LAB.designDesks.map((d) => box("design-desk", d)),
      ...LAB.consultTables.map((t) => circle("consult-table", t.x, t.z, LAB.seatingRadius)),
      box("legal-desk", LAB.legalDesk),
      box("corridor-wall-n", LAB.corridor.westWallNorth),
      box("corridor-wall-s", LAB.corridor.westWallSouth),
      box("corridor-block", LAB.corridor.eastBlock),
      box("corridor-peg", LAB.corridor.pegStub),
      box("atrium-void", LAB.mezz.void),
      box("owner-wall-s", LAB.mezz.wallSouth),
      box("owner-wall-e", LAB.mezz.wallEast),
      circle("owner-table", LAB.mezz.table.x, LAB.mezz.table.z, 1.0),
      npc(2),
    ],
  },
  3: {
    bounds: FLOOR_BOUNDS,
    spawn: (rng) => elevatorArrival(3, rng),
    obstacles: [
      ...PLANT.tanks.map((t) => circle("mixing-tank", t.x, t.z, PLANT.tankRadius)),
      box("conveyor", PLANT.conveyor),
      box("packing", PLANT.packing),
      box("qc-bench", PLANT.qcBench),
      ...PLANT.racks.map((r) => box("rack", r)),
      circle("forklift", PLANT.forklift.x, PLANT.forklift.z, PLANT.forklift.r),
      npc(3),
    ],
  },
  4: {
    bounds: FLOOR_BOUNDS,
    spawn: (rng) => elevatorArrival(4, rng),
    obstacles: [
      ...ROOF.planters.map((p) => box("planter", p)),
      circle("fountain", ROOF.fountain.x, ROOF.fountain.z, ROOF.fountain.r),
      ...ROOF.loungeTables.map((t) => circle("lounge-table", t.x, t.z, ROOF.seatingRadius)),
      npc(4),
    ],
  },
};

const LOCKED_LAB: Layout = { ...FLOOR_LAYOUTS[2], obstacles: [...FLOOR_LAYOUTS[2].obstacles, box("owner-door", LAB.mezz.door)] };

/** The floor as one guest may walk it: the owner's room is closed without access. */
export function layoutFor(floor: FloorNumber, ownerAccess: boolean): Layout {
  return floor === 2 && !ownerAccess ? LOCKED_LAB : FLOOR_LAYOUTS[floor];
}
