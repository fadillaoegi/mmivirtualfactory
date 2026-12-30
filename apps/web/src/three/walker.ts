import { findPath, type Layout, type Vec2 } from "@mmivf/shared";

/** Where the guided tour takes the guest next. A new id means a new walk. */
export interface TourLeg {
  id: string;
  goal: Vec2;
  /** The guest walks by themselves right now; false while the tour is paused or at a stop. */
  walking: boolean;
  onArrive: () => void;
  /** The guest took the controls, or there is no way to the goal. */
  onInterrupt: () => void;
  /** The server put the guest back somewhere else after they had arrived: walk again. */
  onDisplaced: () => void;
}

/** Follows a found path at a steady speed. */
export class Walker {
  private path: Vec2[] = [];
  id: string | null = null;

  /** Returns false when the goal can not be reached. */
  start(id: string, layout: Layout, from: Vec2, to: Vec2, last?: Vec2): boolean {
    this.id = id;
    const path = findPath(layout, from, to);
    this.path = path ? [...path, ...(last ? [last] : [])] : [];
    return path !== null;
  }

  stop(): void {
    this.id = null;
    this.path = [];
  }

  get done(): boolean {
    return this.path.length === 0;
  }

  /** Metres still to walk. */
  remaining(from: Vec2): number {
    let total = 0;
    let here = from;
    for (const p of this.path) {
      total += Math.hypot(p.x - here.x, p.z - here.z);
      here = p;
    }
    return total;
  }

  /** Moves `pos` up to `metres` along the path; returns the heading, or null once there. */
  step(pos: Vec2, metres: number): number | null {
    let heading: number | null = null;
    let left = metres;
    while (left > 0 && this.path.length > 0) {
      const next = this.path[0] as Vec2;
      const dx = next.x - pos.x;
      const dz = next.z - pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 1e-3) heading = Math.atan2(dx, dz);
      if (d <= left) {
        pos.x = next.x;
        pos.z = next.z;
        left -= d;
        this.path.shift();
      } else {
        pos.x += (dx / d) * left;
        pos.z += (dz / d) * left;
        left = 0;
      }
    }
    return heading;
  }
}
