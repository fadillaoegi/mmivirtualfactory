import { angleOf, TICKS, type Aim, type Way } from "./ring";
import { TRIANGLES } from "./warp";

const TAU = Math.PI * 2;
const GREEN = "92, 154, 14", LIME = "190, 242, 80", DARK = "67, 92, 16", CREAM = "250, 250, 243";
/** Shares of the stage's width: the camera picture, and the half width of the frame before and after it turns into a circle. */
const PICTURE = 0.86, SQUARE = 0.43, CIRCLE = 0.365;
const WAYS: Record<Way, number> = { right: 0, down: TAU / 4, left: TAU / 2, up: (TAU * 3) / 4 };

/** Every line of the face mesh once. */
const EDGES: Uint16Array = (() => {
  const seen = new Set<number>();
  for (let i = 0; i < TRIANGLES.length; i += 3)
    for (const [a, b] of [[0, 1], [1, 2], [2, 0]] as const) {
      const p = TRIANGLES[i + a]!, q = TRIANGLES[i + b]!;
      seen.add(Math.min(p, q) * 512 + Math.max(p, q));
    }
  return Uint16Array.from([...seen].flatMap((e) => [Math.floor(e / 512), e % 512]));
})();
/** Strength steps for the mesh lines: lines of one step are drawn in one go. */
const STEPS = 6;

export type Mode = "wait" | "seek" | "circle" | "making" | "done";

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const near = (a: number, b: number) => {
  const d = Math.abs(a - b) % TAU;
  return Math.min(d, TAU - d);
};

/** Draws the moving parts over the camera picture at the screen's own pace, between the detector's readings. */
export class ScanStage {
  mode: Mode = "wait";
  /** The front picture is about to be taken. */
  good = false;
  aim: Aim | null = null;
  lit: Uint8Array = new Uint8Array(TICKS);
  /** The direction still missing, when the guest seems stuck. */
  way: Way | null = null;

  private goal: Float32Array | null = null;
  private readonly at = new Float32Array(478 * 3);
  private placed = false;
  private readonly glow = new Float32Array(TICKS);
  private readonly bulge = new Float32Array(TICKS);
  private morph = 0;
  private mesh = 0;
  private found = 0;
  private grip = 0;
  private veil = 0;
  private tickMark = 0;
  private before = 0;
  private frame = 0;
  private readonly calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  private readonly pen: CanvasRenderingContext2D;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly picture: HTMLElement) {
    this.pen = canvas.getContext("2d")!;
    this.frame = requestAnimationFrame(this.draw);
  }

  close(): void {
    cancelAnimationFrame(this.frame);
  }

  /** The newest points in a picture of this size, or null without a face. */
  face(points: Float32Array | null, width = 1, height = 1): void {
    if (!points) {
      this.goal = null;
      return;
    }
    const by = PICTURE / Math.min(width, height);
    // Mirrored like the video, in shares of the stage, from its middle.
    this.goal = points.map((v, i) => (i % 3 === 0 ? (width / 2 - v) * by : i % 3 === 1 ? (v - height / 2) * by : v * by));
  }

  private readonly draw = (now: number): void => {
    this.frame = requestAnimationFrame(this.draw);
    const dt = Math.min(0.05, (now - this.before) / 1000);
    this.before = now;
    const size = this.canvas.clientWidth;
    if (size === 0) return;
    const sharp = Math.min(2, window.devicePixelRatio || 1);
    if (this.canvas.width !== Math.round(size * sharp)) this.canvas.width = this.canvas.height = Math.round(size * sharp);
    const ease = (value: number, goal: number, speed: number) => goal + (value - goal) * Math.exp(-dt * speed);
    const round = this.mode === "circle" || this.mode === "making" || this.mode === "done";
    this.morph = ease(this.morph, round ? 1 : 0, 7);
    this.grip = ease(this.grip, this.good ? 1 : 0, 9);
    this.veil = ease(this.veil, this.mode === "done" ? 1 : this.mode === "making" ? 0.45 : 0, 8);
    this.tickMark = this.mode === "done" ? Math.min(1, this.tickMark + dt / 0.42) : 0;
    this.follow(dt, ease);

    const g = this.pen, m = this.morph;
    g.setTransform(sharp, 0, 0, sharp, 0, 0);
    g.clearRect(0, 0, size, size);
    g.translate(size / 2, size / 2);
    const half = lerp(SQUARE - 0.02 - 0.012 * this.grip, CIRCLE, m) * size, corner = lerp(half * 0.42, half, m);
    this.picture.style.clipPath = `inset(${(PICTURE / 2) * size - half}px round ${corner}px)`;

    g.save();
    g.beginPath();
    g.roundRect(-half, -half, half * 2, half * 2, corner);
    g.clip();
    this.drawMesh(size, now);
    if (this.way && this.mode === "circle") this.drawArrow(half, now);
    if (this.veil > 0.01) {
      g.fillStyle = `rgba(${CREAM}, ${0.94 * this.veil})`;
      g.fillRect(-half, -half, half * 2, half * 2);
    }
    g.restore();

    if (m < 0.98) this.drawCorners(half, corner, 1 - m, now);
    if (m > 0.02) this.drawTicks(half, m, now, ease);
    if (this.tickMark > 0) this.drawCheck(half);
  };

  /** The mesh glides to the newest reading, so it moves at the screen's pace. */
  private follow(dt: number, ease: (value: number, goal: number, speed: number) => number): void {
    const shown = this.goal !== null && this.mode !== "wait";
    this.mesh = ease(this.mesh, shown && this.mode !== "done" ? 1 : 0, shown ? 6 : 10);
    this.found = shown ? Math.min(1, this.found + dt / 0.7) : this.mesh < 0.05 ? 0 : this.found;
    if (!this.goal) {
      if (this.mesh < 0.05) this.placed = false;
      return;
    }
    const k = this.placed ? 1 - Math.exp(-dt * 26) : 1;
    this.placed = true;
    for (let i = 0; i < this.at.length; i++) this.at[i] = this.at[i]! + (this.goal[i]! - this.at[i]!) * k;
  }

  private drawMesh(size: number, now: number): void {
    if (this.mesh < 0.02) return;
    const g = this.pen, p = this.at;
    const noseX = p[12]!, noseY = p[13]!, top = p[31]!, tall = Math.max(0.01, p[457]! - top), depth = p[14]!;
    const quiet = lerp(0.32, 0.27, this.morph);
    // A band of light runs down the face and up again.
    const band = this.calm ? -9 : 0.5 - 0.65 * Math.cos((now / 2600) * TAU);
    const wave = this.calm ? 9 : this.found * 1.5;
    const aim = this.mode === "circle" && this.aim ? this.aim : null;
    const ax = aim ? Math.cos(aim.angle) : 0, ay = aim ? Math.sin(aim.angle) : 0, pull = aim ? Math.min(1, aim.strength) : 0;
    const strength = (x: number, y: number, z: number) => {
      const out = Math.hypot(x - noseX, y - noseY) / tall;
      if (out > wave) return 0;
      const front = Math.exp(-(((out - wave) / 0.16) ** 2)) * (this.found < 1 ? 1 : 0);
      const run = Math.exp(-((((y - top) / tall - band) / 0.09) ** 2)) * lerp(0.75, 0.5, this.morph);
      const side = pull * Math.max(0, ((x - noseX) * ax + (y - noseY) * ay) / tall) * 1.1;
      // Parts turned away from the camera fade.
      return Math.min(1, (quiet + front + run + side) * Math.max(0.25, 1 - ((depth - z) / tall) * 0.9));
    };
    const lines = Array.from({ length: STEPS }, () => new Path2D()), dots = Array.from({ length: STEPS }, () => new Path2D());
    for (let i = 0; i < EDGES.length; i += 2) {
      const a = EDGES[i]! * 3, b = EDGES[i + 1]! * 3;
      const s = strength((p[a]! + p[b]!) / 2, (p[a + 1]! + p[b + 1]!) / 2, (p[a + 2]! + p[b + 2]!) / 2);
      const path = lines[Math.min(STEPS - 1, Math.floor(s * STEPS))]!;
      if (s < 0.04) continue;
      path.moveTo(p[a]! * size, p[a + 1]! * size);
      path.lineTo(p[b]! * size, p[b + 1]! * size);
    }
    for (let i = 0; i < 468 * 3; i += 3) {
      const s = strength(p[i]!, p[i + 1]!, p[i + 2]!), r = 0.6 + 0.8 * s;
      if (s > 0.04) dots[Math.min(STEPS - 1, Math.floor(s * STEPS))]!.rect(p[i]! * size - r, p[i + 1]! * size - r, r * 2, r * 2);
    }
    for (let s = 0; s < STEPS; s++) {
      const alpha = ((s + 0.6) / STEPS) * this.mesh, colour = s >= 2 ? LIME : "255, 255, 255";
      g.lineWidth = 0.7;
      g.strokeStyle = `rgba(${colour}, ${alpha * 0.6})`;
      g.stroke(lines[s]!);
      g.fillStyle = `rgba(${colour}, ${Math.min(1, alpha * 1.3)})`;
      g.fill(dots[s]!);
    }
  }

  /** The frame's four corners, before it becomes a circle. */
  private drawCorners(half: number, corner: number, alpha: number, now: number): void {
    const g = this.pen, waiting = this.mode === "wait" || !this.goal;
    const breathe = waiting && !this.calm ? 3 * Math.sin(now / 330) : 0;
    const h = half + 7 + breathe, r = corner + 7, arm = half * 0.16 * (1 + 0.6 * this.grip);
    g.lineWidth = 4.5;
    g.lineCap = "round";
    g.strokeStyle = this.good ? `rgba(${GREEN}, ${alpha})` : `rgba(${DARK}, ${alpha * 0.8})`;
    for (const [x, y] of [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const) {
      g.beginPath();
      g.moveTo(x * h, y * (h - r - arm));
      g.lineTo(x * h, y * (h - r));
      g.arcTo(x * h, y * h, x * (h - r), y * h, r);
      g.lineTo(x * (h - r - arm), y * h);
      g.stroke();
    }
  }

  private drawTicks(half: number, m: number, now: number, ease: (value: number, goal: number, speed: number) => number): void {
    const g = this.pen, { aim } = this, finished = this.mode === "making" || this.mode === "done";
    g.lineCap = "round";
    g.lineWidth = Math.max(2, half * 0.024);
    const round = ((now / 900) % 1) * TAU;
    for (let i = 0; i < TICKS; i++) {
      const a = angleOf(i), on = finished || this.lit[i] === 1;
      let push = 0;
      if (finished) push = this.mode === "making" && !this.calm ? 0.8 * Math.exp(-((near(a, round) / 0.5) ** 2)) : 0;
      else if (aim) push = Math.min(1, aim.strength) * Math.exp(-((near(a, aim.angle) / 0.32) ** 2));
      if (this.way && !finished && !on && !this.calm) push = Math.max(push, near(a, WAYS[this.way]) < 0.6 ? 0.35 + 0.35 * Math.sin(now / 170) : 0);
      this.glow[i] = ease(this.glow[i]!, on ? 1 : 0, 10);
      this.bulge[i] = ease(this.bulge[i]!, push, 14);
      const glow = this.glow[i]!, bulge = this.bulge[i]!;
      // Lines grow out one after the other, from the top both ways.
      const grown = Math.min(1, Math.max(0, m * 1.8 - near(a, (TAU * 3) / 4) * 0.25));
      const from = half + half * 0.075, to = from + half * (0.075 + 0.075 * glow + 0.09 * bulge) * grown;
      g.strokeStyle = glow > 0.5 ? `rgba(${GREEN}, ${grown})` : `rgba(${DARK}, ${(0.26 + 0.5 * bulge) * grown})`;
      g.beginPath();
      g.moveTo(Math.cos(a) * from, Math.sin(a) * from);
      g.lineTo(Math.cos(a) * to, Math.sin(a) * to);
      g.stroke();
    }
  }

  private drawArrow(half: number, now: number): void {
    const g = this.pen, a = WAYS[this.way!], beat = this.calm ? 0.5 : (now / 1000) % 1;
    g.save();
    g.rotate(a);
    g.translate(half * (0.66 + 0.14 * beat), 0);
    g.lineWidth = half * 0.06;
    g.lineCap = g.lineJoin = "round";
    g.strokeStyle = `rgba(255, 255, 255, ${this.calm ? 0.95 : 0.3 + 0.7 * Math.sin(beat * Math.PI)})`;
    g.shadowColor = "rgba(0, 0, 0, 0.45)";
    g.shadowBlur = 8;
    g.beginPath();
    g.moveTo(-half * 0.07, -half * 0.12);
    g.lineTo(half * 0.05, 0);
    g.lineTo(-half * 0.07, half * 0.12);
    g.stroke();
    g.restore();
  }

  private drawCheck(half: number): void {
    const g = this.pen, t = 1 - (1 - this.tickMark) ** 3, s = half * 0.42 * (1 + 0.12 * Math.sin(this.tickMark * Math.PI));
    const points = [[-0.95, 0.05], [-0.28, 0.72], [1, -0.68]] as const, first = 0.36;
    g.lineWidth = half * 0.095;
    g.lineCap = g.lineJoin = "round";
    g.strokeStyle = `rgb(${GREEN})`;
    g.beginPath();
    g.moveTo(points[0][0] * s, points[0][1] * s);
    const one = Math.min(1, t / first), two = Math.max(0, (t - first) / (1 - first));
    g.lineTo(lerp(points[0][0], points[1][0], one) * s, lerp(points[0][1], points[1][1], one) * s);
    if (two > 0) g.lineTo(lerp(points[1][0], points[2][0], two) * s, lerp(points[1][1], points[2][1], two) * s);
    g.stroke();
  }
}
