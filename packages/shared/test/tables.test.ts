import { describe, expect, it } from "vitest";
import { FLOOR_LAYOUTS, FLOOR_NUMBERS, MEETING_TABLES, SEAT_REACH, constrainToWorld, findSeat, parseClientMessage, standSpot } from "../src/index";

describe("table meeting geometry", () => {
  it("covers all twelve tables and forty-four existing chairs", () => {
    const tables = Object.values(MEETING_TABLES).flat();
    expect(tables).toHaveLength(12);
    expect(tables.reduce((n, t) => n + t.seats.length, 0)).toBe(44);
    expect(new Set(tables.map((t) => t.id)).size).toBe(12);
  });

  it("keeps every chair approach walkable, within reach, and facing its table", () => {
    for (const floor of FLOOR_NUMBERS) for (const table of MEETING_TABLES[floor]) {
      for (const seat of table.seats) {
        const spot = standSpot(table, seat);
        const free = constrainToWorld(spot, FLOOR_LAYOUTS[floor]);
        expect(Math.hypot(spot.x - free.x, spot.z - free.z), `${table.id} approach`).toBeLessThan(1e-6);
        expect(Math.hypot(spot.x - seat.x, spot.z - seat.z)).toBeLessThan(SEAT_REACH);
        expect(Math.atan2(table.x - seat.x, table.z - seat.z)).toBeCloseTo(seat.ry);
      }
    }
  });

  it("does not expose another floor's chairs or nonexistent seat numbers", () => {
    expect(findSeat(1, { table: "lab-1", seat: 0 })).toBeNull();
    expect(findSeat(4, { table: "roof-1", seat: 3 })).toBeNull();
    expect(findSeat(1, { table: "lobby-1", seat: 0 })).not.toBeNull();
  });

  it("rejects malformed seat/media/signaling messages and permits bounded SDP", () => {
    const parse = (v: unknown) => parseClientMessage(JSON.stringify(v)).ok;
    expect(parse({ t: "sit", table: "lobby-1", seat: -1 })).toBe(false);
    expect(parse({ t: "media", mic: "yes", cam: null, screen: null })).toBe(false);
    expect(parse({ t: "signal", to: "peer", data: { kind: "offer", sdp: "v=0\n" + "a".repeat(6000) } })).toBe(true);
    expect(parse({ t: "signal", to: "peer", data: { kind: "offer", sdp: "a".repeat(50_000) } })).toBe(false);
    expect(parse({ t: "signal", to: "peer", data: { kind: "ice", candidate: "a", sdpMid: null, sdpMLineIndex: -1 } })).toBe(false);
  });
});
