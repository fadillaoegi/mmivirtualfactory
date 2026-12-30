/** Lines around the face. */
export const TICKS = 72;
const TAU = Math.PI * 2;
/** Degrees that count as fully turned; a head nods less far than it turns. */
const FULL = { yaw: 17, pitch: 9 };
/** How far a turn lights up to both sides, as an angle. */
const REACH = 0.24;
/** Lines this close to straight left and right wait until a side picture is taken. */
const SIDE = 0.4;

export type Way = "left" | "right" | "up" | "down";
/** Angles on the screen, which is a mirror: 0 is right, a quarter turn is down. */
const MIDDLE: Record<Way, number> = { right: 0, down: TAU / 4, left: TAU / 2, up: (TAU * 3) / 4 };

const apart = (a: number, b: number) => {
  const d = Math.abs(a - b) % TAU;
  return Math.min(d, TAU - d);
};
export const angleOf = (tick: number) => (tick / TICKS) * TAU;

/** Where the head points, seen from its position in the front picture. */
export interface Aim {
  angle: number;
  /** 1 = turned far enough. */
  strength: number;
}

export function aimOf(yaw: number, pitch: number, from: { yaw: number; pitch: number }): Aim {
  const x = -(yaw - from.yaw) / FULL.yaw, y = (pitch - from.pitch) / FULL.pitch;
  return { angle: (Math.atan2(y, x) + TAU) % TAU, strength: Math.hypot(x, y) };
}

/** The circle a guest completes by moving their head. */
export class Ring {
  readonly lit = new Uint8Array(TICKS);
  private last: Aim | null = null;

  /** Lights the lines the head points at, and those it swept over since the last reading. Returns how many were new. */
  sweep(aim: Aim, have: { left: boolean; right: boolean }): number {
    const before = this.last;
    this.last = aim;
    if (aim.strength < 1) return 0;
    const between = before && before.strength >= 1 && apart(before.angle, aim.angle) < 1.2 ? before.angle : aim.angle;
    const turn = ((aim.angle - between + TAU * 1.5) % TAU) - TAU / 2;
    let fresh = 0;
    for (let i = 0; i < TICKS; i++) {
      if (this.lit[i]) continue;
      const a = angleOf(i);
      if ((!have.left && apart(a, MIDDLE.left) < SIDE) || (!have.right && apart(a, MIDDLE.right) < SIDE)) continue;
      for (let k = 0; k <= 4; k++)
        if (apart(a, between + (turn * k) / 4) <= REACH) {
          this.lit[i] = 1;
          fresh++;
          break;
        }
    }
    return fresh;
  }

  get progress(): number {
    return this.lit.reduce((n, v) => n + v, 0) / TICKS;
  }

  /** The side with the most lines still dark. */
  missing(): Way | null {
    let best: Way | null = null, most = 0;
    for (const way of ["left", "right", "up", "down"] as const) {
      const dark = this.lit.reduce((n, v, i) => n + (!v && apart(angleOf(i), MIDDLE[way]) <= TAU / 8 ? 1 : 0), 0);
      if (dark > most) [best, most] = [way, dark];
    }
    return best;
  }
}
