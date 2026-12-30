import { LAB, LOBBY, OWNER_TABLE_ID, ROOF, type FloorNumber, type Vec2 } from "./layout";
import { l, type L } from "./i18n";

export interface SeatRef { table: string; seat: number }
export interface SeatDef extends Vec2 { ry: number }
export interface TableDef extends Vec2 {
  id: string;
  floor: FloorNumber;
  title: L;
  seats: readonly SeatDef[];
  seatHeight: number;
  obstacleRadius: number;
}

export const SEAT_REACH = 2.2;

function table(floor: FloorNumber, prefix: string, i: number, p: Vec2, count: number, distance: number, offset: number, seatHeight: number, obstacleRadius: number): TableDef {
  return {
    ...p, floor, id: `${prefix}-${i + 1}`, title: l(`Meja ${i + 1}`, `Table ${i + 1}`), seatHeight, obstacleRadius,
    seats: Array.from({ length: count }, (_, n) => {
      const angle = n * Math.PI * 2 / count + offset;
      const x = p.x + Math.cos(angle) * distance;
      const z = p.z + Math.sin(angle) * distance;
      return { x, z, ry: Math.atan2(p.x - x, p.z - z) };
    }),
  };
}

/** Private table inside the owner's meeting room on the floor-2 mezzanine. */
const OWNER_TABLE: TableDef = {
  ...table(2, "owner", 0, LAB.mezz.table, 4, 1.1, Math.PI / 4, 0.5, 1.0),
  id: OWNER_TABLE_ID,
  title: l("Meja Owner", "Owner's Table"),
};

/** These positions also drive the rendered chairs, so seating and visuals cannot drift. */
export const MEETING_TABLES: Record<FloorNumber, readonly TableDef[]> = {
  1: LOBBY.tables.map((p, i) => table(1, "lobby", i, p, 4, 1.78, Math.PI / 4, 0.63, LOBBY.seatingRadius)),
  2: [...LAB.consultTables.map((p, i) => table(2, "lab", i, p, 4, 1.45, Math.PI / 4, 0.5, LAB.seatingRadius)), OWNER_TABLE],
  3: [],
  4: ROOF.loungeTables.map((p, i) => table(4, "roof", i, p, 3, 1.2, i, 0.48, ROOF.seatingRadius)),
};

export function findTable(floor: FloorNumber, id: string): TableDef | undefined {
  return MEETING_TABLES[floor].find((t) => t.id === id);
}

export function findSeat(floor: FloorNumber, ref: SeatRef): { table: TableDef; seat: SeatDef } | null {
  const t = findTable(floor, ref.table);
  const seat = t?.seats[ref.seat];
  return t && seat ? { table: t, seat } : null;
}

/** Stand beyond the whole seating cluster, rather than inside the table's collision area. */
export function standSpot(table: TableDef, seat: SeatDef): Vec2 {
  const dx = seat.x - table.x, dz = seat.z - table.z;
  const distance = Math.hypot(dx, dz);
  const reach = table.obstacleRadius + 0.55;
  return { x: table.x + dx / distance * reach, z: table.z + dz / distance * reach };
}

export function seatZones(floor: FloorNumber) {
  return MEETING_TABLES[floor].flatMap((t) => t.seats.map((seat, index) => ({
    kind: "seat" as const, table: t.id, seat: index, ...standSpot(t, seat), r: 0.95,
  })));
}
