import type { Reading } from "./reading";
import { aimOf, Ring, type Aim, type Way } from "./ring";
import { skinColour, type View } from "./warp";

/** What the guest should do now; the texts are `scan*` in i18n. */
export type Hint = "none" | "many" | "closer" | "back" | "centre" | "dark" | "bright" | "straight" | "eyes" | "hold" | "circle" | Way;

/** Degrees the head must turn for a side picture; more, and the detector starts guessing. */
const TURN = { from: 17, best: 27, to: 42 };
/** The face must be good for this long, and this many readings, before the front picture is taken: nobody is caught mid-movement. */
const STEADY_MS = 650;
const STEADY = 4;
/** Degrees between two readings that blur the picture. */
const FAST = 8;
/** Without progress for this long, the hint names a direction instead of the circle. */
const STUCK_MS = 2200;

type Side = { view: View; score: number };

/** One scan: first a picture from the front, then a circle with the head, which brings the side pictures. */
export class Scan {
  readonly ring = new Ring();
  front: View | null = null;
  hint: Hint = "none";
  aim: Aim | null = null;
  private zero = { yaw: 0, pitch: 0 };
  private steady = 0;
  private steadySince = 0;
  private moved = 0;
  private last: Reading | null = null;
  private readonly best: { left: Side | null; right: Side | null } = { left: null, right: null };

  get sides(): View[] {
    return [this.best.left, this.best.right].flatMap((s) => (s ? [s.view] : []));
  }

  get complete(): boolean {
    return this.front !== null && this.ring.progress === 1;
  }

  /** Takes in what the detector saw in `picture`. */
  see(reading: Reading, picture: HTMLCanvasElement, now: number): void {
    const before = this.last;
    this.last = reading;
    this.aim = null;
    const place = this.placement(reading, picture);
    if (place) {
      this.steady = 0;
      this.hint = place;
      return;
    }
    if (!this.front) this.lookFront(reading, picture, now);
    else this.lookAround(reading, picture, before, now);
  }

  private placement({ faces, points }: Reading, { width, height }: HTMLCanvasElement): Hint | null {
    if (faces === 0) return "none";
    if (faces > 1) return "many";
    const x = (i: number) => points[i * 3]!, y = (i: number) => points[i * 3 + 1]!;
    // The guest sees a circle as wide as the picture's shorter side.
    const short = Math.min(width, height), around = this.front ? 0.24 : 0.14;
    // From forehead to chin; a nodding head looks shorter, so its width counts too.
    const tall = Math.max(Math.hypot(x(152) - x(10), y(152) - y(10)), this.front ? 0 : 1.1 * Math.abs(x(454) - x(234))) / short;
    if (tall < (this.front ? 0.32 : 0.4)) return "closer";
    if (tall > (this.front ? 0.95 : 0.86)) return "back";
    const offX = ((x(234) + x(454)) / 2 - width / 2) / short, offY = ((y(10) + y(152)) / 2 - height / 2) / short;
    return Math.abs(offX) > around || Math.abs(offY) > around ? "centre" : null;
  }

  private lookFront(reading: Reading, picture: HTMLCanvasElement, now: number): void {
    const { yaw, pitch, points } = reading;
    if (Math.abs(yaw) > 7 || Math.abs(pitch) > 13) this.hint = "straight";
    else if (reading.blink > 0.5 || reading.mouth > 0.25) this.hint = "eyes";
    else {
      this.hint = "hold";
      if (this.steady === 0) this.steadySince = now;
      if (++this.steady < STEADY || now - this.steadySince < STEADY_MS) return;
      const view = viewOf(reading, picture);
      const flat = Float32Array.from({ length: 936 }, (_, i) => points[Math.floor(i / 2) * 3 + (i % 2)]!);
      const [r, g, b] = skinColour(view.picture, flat, picture.width / 400);
      const light = (r + g + b) / 3;
      if (light >= 45 && light <= 238) {
        this.front = view;
        this.zero = { yaw, pitch };
        this.moved = now;
        this.hint = "circle";
        return;
      }
      this.hint = light < 45 ? "dark" : "bright";
    }
    this.steady = 0;
  }

  private lookAround(reading: Reading, picture: HTMLCanvasElement, before: Reading | null, now: number): void {
    const { yaw, pitch } = reading;
    this.aim = aimOf(yaw, pitch, this.zero);
    const turned = Math.abs(yaw), side = yaw > 0 ? "left" : "right";
    if (turned >= TURN.from && turned <= TURN.to && Math.abs(pitch) <= 22) {
      // The best picture is turned about right, level, and not blurred by a fast movement.
      const speed = before?.faces ? Math.hypot(yaw - before.yaw, pitch - before.pitch) : FAST;
      const score = -Math.abs(turned - TURN.best) - 0.5 * Math.abs(pitch - this.zero.pitch) - 2 * speed;
      const known = this.best[side];
      if (speed < FAST && (!known || score > known.score + 1)) this.best[side] = { view: viewOf(reading, picture), score };
    }
    if (this.ring.sweep(this.aim, { left: this.best.left !== null, right: this.best.right !== null }) > 0) this.moved = now;
    this.hint = now - this.moved > STUCK_MS ? (this.ring.missing() ?? "circle") : "circle";
  }
}

const viewOf = (reading: Reading, picture: HTMLCanvasElement): View => ({
  picture: picture.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, picture.width, picture.height),
  points: reading.points,
});
