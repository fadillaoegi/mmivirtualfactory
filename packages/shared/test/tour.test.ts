import { describe, expect, it } from "vitest";
import {
  FLOOR_NUMBERS, NPC_SPOTS, SEAT_REACH, TOUR_STOPS, besideSpot, clearLine, elevatorArrival, elevatorZone, entranceSpawn, findPath, firstStopOn, inOwnerRoom,
  isFree, layoutFor, pathLength, tourStop, type FloorNumber, type Vec2,
} from "../src/index";

function expectWalkable(floor: FloorNumber, from: Vec2, to: Vec2, label: string): number {
  const layout = layoutFor(floor, false);
  const path = findPath(layout, from, to);
  expect(path, label).not.toBeNull();
  let here = from;
  path!.forEach((p, i) => {
    // The first step may leave a spot that touches furniture; everything after must be clear.
    if (i > 0 || isFree(from, layout)) expect(clearLine(here, p, layout), `${label} leg ${i}`).toBe(true);
    here = p;
  });
  expect(Math.hypot(here.x - to.x, here.z - to.z), `${label} end`).toBeLessThan(0.3);
  return pathLength(from, path!);
}

describe("guided tour", () => {
  it("visits real info points, floor by floor, from the lobby up", () => {
    const floors = TOUR_STOPS.map((_, i) => tourStop(i)!.floor);
    expect(floors).toEqual([...floors].sort());
    expect(new Set(floors).size).toBe(4);
    for (const f of FLOOR_NUMBERS) expect(tourStop(firstStopOn(f))!.floor).toBe(f);
    expect(tourStop(TOUR_STOPS.length)).toBeUndefined();
  });

  it("can walk every leg, including to and from the lift, without touching anything", () => {
    let metres = 0;
    for (const floor of FLOOR_NUMBERS) {
      const stops = TOUR_STOPS.map((_, i) => tourStop(i)!).filter((s) => s.floor === floor);
      let here: Vec2 = floor === 1 ? entranceSpawn(() => 0.5) : elevatorArrival(floor, () => 0.5);
      for (const s of [...stops, ...(floor < 4 ? [{ id: "lift", ...elevatorZone(floor) }] : [])]) {
        metres += expectWalkable(floor, here, s, `floor ${floor} to ${s.id}`);
        here = s;
      }
    }
    expect(metres).toBeGreaterThan(100);
    expect(metres).toBeLessThan(300);
  });

  it("starts from any corner: every spawn and every stop reaches every other stop on its floor", () => {
    for (const floor of FLOOR_NUMBERS) {
      const stops = TOUR_STOPS.map((_, i) => tourStop(i)!).filter((s) => s.floor === floor);
      for (const a of [elevatorZone(floor), { x: -5, z: 9.9 }, { x: 13, z: 9.5 }]) for (const b of stops) expectWalkable(floor, a, b, `floor ${floor} corner to ${b.id}`);
    }
  });

  it("gives the guide a free spot beside the guest and a way there from their post", () => {
    for (let i = 0; i < TOUR_STOPS.length; i++) {
      const s = tourStop(i)!;
      const layout = layoutFor(s.floor, false);
      const spot = besideSpot(s, layout);
      expect(isFree(spot, layout), s.id).toBe(true);
      expect(Math.hypot(spot.x - s.x, spot.z - s.z), s.id).toBeGreaterThan(0.9);
      expect(Math.hypot(spot.x - s.x, spot.z - s.z), s.id).toBeLessThan(SEAT_REACH);
      expect(findPath(layout, NPC_SPOTS[s.floor], spot), s.id).not.toBeNull();
    }
  });

  it("does not find a way through the owner room's locked door", () => {
    const inside = { x: -3, z: -7.8 };
    expect(inOwnerRoom(2, inside)).toBe(true);
    expect(findPath(layoutFor(2, false), elevatorZone(2), inside)).toBeNull();
    expectWalkable(2, elevatorZone(2), { x: 6.5, z: -4.3 }, "lab");
    expect(findPath(layoutFor(2, true), elevatorZone(2), inside)).not.toBeNull();
  });
});
