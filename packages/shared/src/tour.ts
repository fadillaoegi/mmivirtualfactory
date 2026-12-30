import type { FloorNumber, Layout, Vec2 } from "./layout";
import { clearLine, isFree } from "./path";
import { findStation, type Station } from "./stations";

/** Stops of the guided tour, in walking order from the lobby to the rooftop (info point ids). */
export const TOUR_STOPS = [
  "reception",
  "process",
  "certification",
  "market",
  "formulation",
  "stability",
  "design",
  "legal",
  "mixing",
  "filling",
  "qc",
  "packing",
  "plant-aloe",
  "lounge",
  "view",
] as const;

export function tourStop(index: number): Station | undefined {
  const id = TOUR_STOPS[index];
  return id === undefined ? undefined : findStation(id);
}

/** Where a tour begins when the guest asks for a guide on this floor. */
export function firstStopOn(floor: FloorNumber): number {
  return Math.max(0, TOUR_STOPS.findIndex((id) => findStation(id)?.floor === floor));
}

/** A free spot next to the guest's, for the guide; to the side or ahead so the camera sees both. */
export function besideSpot(goal: Vec2, layout: Layout): Vec2 {
  for (const angle of [-0.35, Math.PI + 0.35, -0.9, Math.PI + 0.9, 0.3, Math.PI - 0.3, Math.PI / 2, -Math.PI / 2]) {
    for (const reach of [1.25, 1]) {
      const p = { x: goal.x + Math.cos(angle) * reach, z: goal.z + Math.sin(angle) * reach };
      if (isFree(p, layout) && clearLine(p, goal, layout)) return p;
    }
  }
  return goal;
}
