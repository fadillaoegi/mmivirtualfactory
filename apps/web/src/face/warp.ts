import type { CharacterId } from "@mmivf/shared";
import data from "./points.json";

/**
 * The geometry and pixel work behind scanned faces, without any DOM or three.js. A face is described
 * by MediaPipe's 478 points. `points.json` holds where each point lies on every character: in the head
 * texture (`uv`), on the model in centimetres (`at`), and as the detector saw it (`seen`), so a guest's
 * points are compared with points measured in the same way.
 */
export interface CharacterPoints {
  uv: number[];
  at: number[];
  seen: number[];
  iris: number[];
}
const DATA = data as { triangles: number[]; outline: number[]; characters: Record<CharacterId, CharacterPoints> };
export const TRIANGLES = DATA.triangles;
export const pointsOf = (id: CharacterId): CharacterPoints => DATA.characters[id];
const COUNT = 468;

export interface Pixels {
  data: Uint8ClampedArray | Float32Array;
  width: number;
  height: number;
}
export type RGB = readonly [number, number, number];

/** The part of a head texture that a scanned picture covers, as fractions of the texture, from the top left. */
export const PATCH = { x: 0.27, y: 0.13, size: 0.46 };

/** Point positions in the picture that is stored: the average layout of all characters, 0–1 from the top left. */
export const LAYOUT: Float32Array = (() => {
  const all = Object.values(DATA.characters);
  const out = new Float32Array(COUNT * 2);
  for (let i = 0; i < COUNT; i++) {
    let u = 0, v = 0;
    for (const c of all) {
      u += c.uv[i * 2]!;
      v += 1 - c.uv[i * 2 + 1]!;
    }
    out[i * 2] = (u / all.length - PATCH.x) / PATCH.size;
    out[i * 2 + 1] = (v / all.length - PATCH.y) / PATCH.size;
  }
  return out;
})();

/** 0 on the outline of the face, 1 from the third ring of points inwards: scans fade out at the edge. */
export const INNER: Float32Array = (() => {
  const ring = new Int8Array(COUNT).fill(99);
  for (const i of DATA.outline) ring[i] = 0;
  for (let pass = 0; pass < 3; pass++)
    for (let t = 0; t < TRIANGLES.length; t += 3) {
      const tri = [TRIANGLES[t]!, TRIANGLES[t + 1]!, TRIANGLES[t + 2]!];
      const least = Math.min(...tri.map((i) => ring[i]!));
      for (const i of tri) if (ring[i]! > least + 1) ring[i] = least + 1;
    }
  return Float32Array.from(ring, (r) => [0, 0.45, 0.85][r] ?? 1);
})();

/**
 * Draws the face mesh: for every pixel under a triangle calls `put` with its index, the matching place
 * in the source, and the blend of the three corner weights.
 */
export function drawMesh(width: number, height: number, to: ArrayLike<number>, from: ArrayLike<number>, weight: ArrayLike<number>, put: (pixel: number, x: number, y: number, w: number) => void): void {
  for (let t = 0; t < TRIANGLES.length; t += 3) {
    const a = TRIANGLES[t]!, b = TRIANGLES[t + 1]!, c = TRIANGLES[t + 2]!;
    const ax = to[a * 2]!, ay = to[a * 2 + 1]!, bx = to[b * 2]!, by = to[b * 2 + 1]!, cx = to[c * 2]!, cy = to[c * 2 + 1]!;
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (Math.abs(area) < 1e-9) continue;
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(width - 1, Math.ceil(Math.max(ax, bx, cx)));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), y1 = Math.min(height - 1, Math.ceil(Math.max(ay, by, cy)));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5, py = y + 0.5;
        const u = ((bx - px) * (cy - py) - (cx - px) * (by - py)) / area;
        const v = ((cx - px) * (ay - py) - (ax - px) * (cy - py)) / area;
        const w = 1 - u - v;
        if (u < -1e-4 || v < -1e-4 || w < -1e-4) continue;
        put(y * width + x, u * from[a * 2]! + v * from[b * 2]! + w * from[c * 2]!, u * from[a * 2 + 1]! + v * from[b * 2 + 1]! + w * from[c * 2 + 1]!, u * weight[a]! + v * weight[b]! + w * weight[c]!);
      }
  }
}

/** One channel at a fractional place, smoothly between pixels. */
export function sample(p: Pixels, x: number, y: number, channel: number): number {
  const fx = Math.min(Math.max(x - 0.5, 0), p.width - 1.001), fy = Math.min(Math.max(y - 0.5, 0), p.height - 1.001);
  const ix = Math.floor(fx), iy = Math.floor(fy), dx = fx - ix, dy = fy - iy;
  const at = (iy * p.width + ix) * 4 + channel, down = p.width * 4;
  return (p.data[at]! * (1 - dx) + p.data[at + 4]! * dx) * (1 - dy) + (p.data[at + down]! * (1 - dx) + p.data[at + down + 4]! * dx) * dy;
}

/** Cheeks and forehead: plain skin on nearly everyone. */
const SKIN_POINTS = [50, 280, 205, 425, 101, 330, 118, 347, 151, 108, 337];
/** Median colour at some points of a picture; the median ignores a shadow, a mole or a strand of hair. */
export function skinColour(p: Pixels, points: ArrayLike<number>, reach: number, which: readonly number[] = SKIN_POINTS): RGB {
  const seen: RGB[] = [];
  for (const i of which)
    for (let dy = -2; dy <= 2; dy++)
      for (let dx = -2; dx <= 2; dx++) {
        const x = points[i * 2]! + dx * reach, y = points[i * 2 + 1]! + dy * reach;
        if (x < 0 || y < 0 || x >= p.width || y >= p.height) continue;
        seen.push([sample(p, x, y, 0), sample(p, x, y, 1), sample(p, x, y, 2)]);
      }
  seen.sort((a, b) => a[0] + a[1] + a[2] - b[0] - b[1] - b[2]);
  const middle = seen.slice(Math.floor(seen.length * 0.35), Math.ceil(seen.length * 0.75));
  const mean = (c: number) => middle.reduce((s, x) => s + x[c]!, 0) / Math.max(1, middle.length);
  return [mean(0), mean(1), mean(2)];
}

/** Turns, scales and moves `points` (x, y, z triples) to lie on `onto` as well as possible. */
export function align(points: ArrayLike<number>, onto: ArrayLike<number>, count = COUNT): Float32Array {
  const a = [0, 0, 0], b = [0, 0, 0];
  for (let i = 0; i < count; i++)
    for (let k = 0; k < 3; k++) {
      a[k]! += points[i * 3 + k]! / count;
      b[k]! += onto[i * 3 + k]! / count;
    }
  const m = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  let size = 0;
  for (let i = 0; i < count; i++)
    for (let r = 0; r < 3; r++) {
      const p = points[i * 3 + r]! - a[r]!;
      size += p * p;
      for (let c = 0; c < 3; c++) m[r * 3 + c]! += p * (onto[i * 3 + c]! - b[c]!);
    }
  // Horn's method: the best rotation is the main eigenvector of this 4×4 matrix, as a quaternion.
  const [xx, xy, xz, yx, yy, yz, zx, zy, zz] = m as [number, number, number, number, number, number, number, number, number];
  const n = [
    [xx + yy + zz, yz - zy, zx - xz, xy - yx],
    [yz - zy, xx - yy - zz, xy + yx, zx + xz],
    [zx - xz, xy + yx, yy - xx - zz, yz + zy],
    [xy - yx, zx + xz, yz + zy, zz - xx - yy],
  ];
  // Shifted so the largest eigenvalue is also the largest in size, then found by repeated multiplication.
  const shift = Math.max(...n.map((row) => row.reduce((s, x) => s + Math.abs(x), 0)));
  let q = [1, 0.01, 0.01, 0.01];
  for (let k = 0; k < 200; k++) {
    const next = n.map((row, r) => row.reduce((s, x, c) => s + x * q[c]!, shift * q[r]!));
    const length = Math.hypot(...next) || 1;
    q = next.map((x) => x / length);
  }
  const [w, x, y, z] = q as [number, number, number, number];
  const rot = [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y), 2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x), 2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)];
  let along = 0;
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) along += rot[c * 3 + r]! * m[r * 3 + c]!;
  const scale = size > 0 ? along / size : 1;
  const total = Math.floor(points.length / 3), out = new Float32Array(total * 3);
  for (let i = 0; i < total; i++) {
    const p = [0, 1, 2].map((k) => points[i * 3 + k]! - a[k]!);
    for (let k = 0; k < 3; k++) out[i * 3 + k] = b[k]! + scale * (rot[k * 3]! * p[0]! + rot[k * 3 + 1]! * p[1]! + rot[k * 3 + 2]! * p[2]!);
  }
  return out;
}

const eyeDistance = (p: ArrayLike<number>) => Math.hypot(p[99]! - p[789]!, p[100]! - p[790]!, p[101]! - p[791]!);
/** Farthest a point of the model may move, centimetres: a bad scan can't tear the face apart. */
const FARTHEST = 1.5;

/** How far each point of a character's face moves, in centimetres, to take the guest's shape. */
export function shapeOffsets(id: CharacterId, shape: ArrayLike<number>): Float32Array {
  const { seen, at } = pointsOf(id);
  const guest = align(shape, seen);
  const cm = eyeDistance(at) / eyeDistance(seen);
  const out = new Float32Array(COUNT * 3);
  for (let i = 0; i < COUNT; i++) {
    // Depth from one camera is a guess, so it counts for less.
    const d = [0, 1, 2].map((k) => (guest[i * 3 + k]! - seen[i * 3 + k]!) * cm * (k === 2 ? 0.5 : 0.9));
    const far = Math.hypot(...d), limit = far > FARTHEST ? FARTHEST / far : 1;
    for (let k = 0; k < 3; k++) out[i * 3 + k] = d[k]! * limit;
  }
  return out;
}

const smooth = (from: number, to: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const chroma = (r: number, g: number, b: number): [number, number] => {
  const s = r + g + b + 1e-3;
  return [r / s, g / s];
};

const BEARDED: ReadonlySet<CharacterId> = new Set(["man-kurta"]);

/** Paints a guest's face into a copy of a character's head texture and gives all its skin the guest's tone. */
export function paintHead(head: Pixels, id: CharacterId, patch: Pixels, skin: RGB, iris: RGB): { from: RGB; gain: RGB } {
  const { width, height, data: d } = head;
  const points = pointsOf(id);
  const to = new Float32Array(COUNT * 2), from = new Float32Array(COUNT * 2);
  for (let i = 0; i < COUNT; i++) {
    to[i * 2] = points.uv[i * 2]! * width;
    to[i * 2 + 1] = (1 - points.uv[i * 2 + 1]!) * height;
    from[i * 2] = LAYOUT[i * 2]! * patch.width;
    from[i * 2 + 1] = LAYOUT[i * 2 + 1]! * patch.height;
  }
  const own = skinColour(head, to, width / 512);
  const gain = [0, 1, 2].map((k) => Math.min(2.2, Math.max(0.3, skin[k]! / Math.max(8, own[k]!)))) as unknown as RGB;
  const [cr, cg] = chroma(...own), light = own[0] + own[1] + own[2];
  // Neck, ears and jaw: pixels coloured like this character's skin, not hair, cloth or eyes.
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const u = x / width, w = y / height;
      // The mouth's inside and the eyeball share the texture, lower left.
      if ((u < 0.14 && w > 0.59) || (u < 0.23 && w > 0.79) || (u < 0.36 && w > 0.84)) continue;
      const i = (y * width + x) * 4, r = d[i]!, g = d[i + 1]!, b = d[i + 2]!;
      const [pr, pg] = chroma(r, g, b);
      if (BEARDED.has(id) && u > 0.27 && u < 0.73 && w > 0.36 && w < 0.62) {
        // This character's own beard would frame a face that has none.
        const shave = (1 - smooth(0.45, 0.75, (r + g + b) / light)) * smooth(0.36, 0.43, w);
        for (let k = 0; k < 3; k++) d[i + k] = d[i + k]! * (1 - shave) + skin[k]! * 0.86 * shave;
        if (shave > 0.5) continue;
      }
      const m = (1 - smooth(0.035, 0.075, Math.hypot(pr - cr, pg - cg))) * smooth(0.3, 0.55, (r + g + b) / light);
      if (m <= 0) continue;
      d[i] = r * (1 + (gain[0] - 1) * m);
      d[i + 1] = g * (1 + (gain[1] - 1) * m);
      d[i + 2] = b * (1 + (gain[2] - 1) * m);
    }
  drawMesh(width, height, to, from, INNER, (pixel, x, y, w) => {
    const a = smooth(0, 1, w), i = pixel * 4;
    for (let k = 0; k < 3; k++) d[i + k] = d[i + k]! * (1 - a) + sample(patch, x, y, k) * a;
  });
  // Both eyeballs share one picture in the texture.
  if (points.iris.length === 2) {
    const ex = points.iris[0]! * width, ey = (1 - points.iris[1]!) * height, radius = 0.019 * width;
    for (let y = Math.floor(ey - radius); y <= ey + radius; y++)
      for (let x = Math.floor(ex - radius); x <= ex + radius; x++) {
        const i = (y * width + x) * 4, a = 1 - smooth(0.8, 1, Math.hypot(x - ex, y - ey) / radius);
        // The original's light and dark streaks, in the guest's colour; the pupil stays black.
        const tone = Math.min(1.7, (d[i]! + d[i + 1]! + d[i + 2]!) / 330);
        for (let k = 0; k < 3; k++) d[i + k] = d[i + k]! * (1 - a) + Math.min(255, iris[k]! * tone) * a;
      }
  }
  return { from: own, gain };
}

/** One camera picture with the points found on it, in pixels (z in the same unit, towards the camera). */
export interface View {
  picture: Pixels;
  points: Float32Array;
}

/** How squarely each point faces the camera, 0–1. */
function facing(points: Float32Array): Float32Array {
  const sum = new Float32Array(COUNT * 3);
  for (let t = 0; t < TRIANGLES.length; t += 3) {
    const [a, b, c] = [TRIANGLES[t]! * 3, TRIANGLES[t + 1]! * 3, TRIANGLES[t + 2]! * 3];
    const u = [0, 1, 2].map((k) => points[b + k]! - points[a + k]!), v = [0, 1, 2].map((k) => points[c + k]! - points[a + k]!);
    const n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
    for (const i of [a, b, c]) for (let k = 0; k < 3; k++) sum[i + k]! += n[k]!;
  }
  // The triangle list may run either way round; the middle of the face always looks at the camera.
  const sign = Math.sign(sum[4 * 3 + 2]!) || 1;
  return Float32Array.from({ length: COUNT }, (_, i) => Math.max(0, (sign * sum[i * 3 + 2]!) / (Math.hypot(sum[i * 3]!, sum[i * 3 + 1]!, sum[i * 3 + 2]!) || 1)));
}

/**
 * Lays one front view and, when there are any, side views flat into the stored picture. Eyes, nose and
 * mouth come from the front; the sides of the face from whichever view saw them best.
 */
export function flatten(views: readonly View[], size: number): { patch: Pixels; skin: RGB } {
  const to = LAYOUT.map((x) => x * size);
  const flat = (p: Float32Array) => Float32Array.from({ length: COUNT * 2 }, (_, i) => p[Math.floor(i / 2) * 3 + (i % 2)]!);
  const sum = new Float32Array(size * size * 4);
  const front = views[0]!, frontFlat = flat(front.points);
  const reach = Math.abs(frontFlat[454 * 2]! - frontFlat[234 * 2]!) / 150;
  const skin = skinColour(front.picture, frontFlat, reach);
  views.forEach((view, n) => {
    const from = flat(view.points), square = facing(view.points);
    const weight = Float32Array.from({ length: COUNT }, (_, i) => {
      const out = Math.abs(LAYOUT[i * 2]! - LAYOUT[4 * 2]!);
      return n === 0 ? square[i]! ** 3 + 0.002 : square[i]! ** 3 * smooth(0.13, 0.24, out);
    });
    // Automatic exposure differs a little between pictures: match each side to the front on its own cheek.
    let fix = [1, 1, 1];
    if (n > 0) {
      const cheek = square[50]! > square[280]! ? [50, 205, 101, 118] : [280, 425, 330, 347];
      const here = skinColour(view.picture, from, reach, cheek), there = skinColour(front.picture, frontFlat, reach, cheek);
      fix = [0, 1, 2].map((k) => Math.min(1.4, Math.max(0.7, there[k]! / Math.max(8, here[k]!))));
    }
    drawMesh(size, size, to, from, weight, (pixel, x, y, w) => {
      const i = pixel * 4;
      if (w <= 0) return;
      for (let k = 0; k < 3; k++) sum[i + k]! += sample(view.picture, x, y, k) * fix[k]! * w;
      sum[i + 3]! += w;
    });
  });
  const data = new Uint8ClampedArray(size * size * 4);
  for (let i = 0; i < data.length; i += 4) {
    const w = sum[i + 3]!;
    for (let k = 0; k < 3; k++) data[i + k] = w > 1e-6 ? sum[i + k]! / w : skin[k]!;
    data[i + 3] = 255;
  }
  const patch = { data, width: size, height: size };
  evenLight(patch, to);
  hideHair(patch, to, skin);
  return { patch, skin: skinColour(patch, to, size / 256) };
}

/** Takes out light that falls from one side, by bringing the broad brightness of both halves together. */
function evenLight(p: Pixels, to: ArrayLike<number>): void {
  const cells = 12, size = p.width, grid = new Float32Array(cells * cells), n = new Float32Array(cells * cells);
  drawMesh(size, size, to, to, INNER, (pixel) => {
    const x = pixel % size, y = Math.floor(pixel / size), c = Math.floor((y / size) * cells) * cells + Math.floor((x / size) * cells);
    grid[c]! += p.data[pixel * 4]! + p.data[pixel * 4 + 1]! + p.data[pixel * 4 + 2]!;
    n[c]! += 1;
  });
  const factor = new Float32Array(cells * cells * 4).fill(1);
  for (let y = 0; y < cells; y++)
    for (let x = 0; x < cells; x++) {
      const a = y * cells + x, b = y * cells + (cells - 1 - x);
      if (n[a]! < 40 || n[b]! < 40) continue;
      const here = grid[a]! / n[a]!, there = grid[b]! / n[b]!;
      factor[a * 4] = Math.min(1.35, Math.max(0.72, Math.sqrt(there / Math.max(1, here))));
    }
  const map = { data: factor, width: cells, height: cells };
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const f = sample(map, ((x + 0.5) / size) * cells, ((y + 0.5) / size) * cells, 0), i = (y * size + x) * 4;
      for (let k = 0; k < 3; k++) p.data[i + k] = p.data[i + k]! * f;
    }
}

/** Near the edge of the face, hair, a scarf or background turns into plain skin; brows, eyes and beard stay. */
function hideHair(p: Pixels, to: ArrayLike<number>, skin: RGB): void {
  const [cr, cg] = chroma(...skin), light = skin[0] + skin[1] + skin[2], brow = to[105 * 2 + 1]!;
  drawMesh(p.width, p.height, to, to, INNER, (pixel, _x, y, w) => {
    // Above the brows more of it is hair, so look further in.
    const edge = 1 - smooth(y < brow ? 0.75 : 0.35, 1, w);
    if (edge <= 0) return;
    const i = pixel * 4, r = p.data[i]!, g = p.data[i + 1]!, b = p.data[i + 2]!;
    const [pr, pg] = chroma(r, g, b);
    const bright = (r + g + b) / light;
    const other = Math.max(smooth(0.03, 0.07, Math.hypot(pr - cr, pg - cg)), 1 - smooth(0.45, 0.7, bright), smooth(1.25, 1.5, bright)) * edge;
    for (let k = 0; k < 3; k++) p.data[i + k] = p.data[i + k]! * (1 - other) + skin[k]! * other;
  });
}

/** The stored shape: upright, centred, and in thousandths of the distance between the outer eye corners. */
export function shapeOf(points: Float32Array, unit: number): number[] {
  const upright = align(points, pointsOf("man-shirt").seen);
  const scale = unit / eyeDistance(upright), centre = [upright[4 * 3]!, upright[4 * 3 + 1]!, upright[4 * 3 + 2]!];
  return Array.from(upright, (v, i) => Math.round((v - centre[i % 3]!) * scale));
}
