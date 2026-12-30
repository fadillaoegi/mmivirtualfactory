import assert from "node:assert/strict";
import { test } from "node:test";
import { CHARACTER_IDS, FACE_POINTS, FACE_UNIT } from "@mmivf/shared";
import { INNER, LAYOUT, TRIANGLES, align, drawMesh, flatten, paintHead, pointsOf, shapeOf, shapeOffsets, type Pixels } from "../src/face/warp";

const plain = (size: number, r: number, g: number, b: number): Pixels => {
  const data = new Uint8ClampedArray(size * size * 4);
  for (let i = 0; i < data.length; i += 4) data.set([r, g, b, 255], i);
  return { data, width: size, height: size };
};
const pixel = (p: Pixels, u: number, v: number) => [...p.data.slice((Math.floor(v * p.height) * p.width + Math.floor(u * p.width)) * 4).slice(0, 3)];

test("every character has all face points inside the head texture", () => {
  for (const id of CHARACTER_IDS) {
    const c = pointsOf(id);
    assert.deepEqual([c.uv.length, c.at.length, c.seen.length, c.iris.length], [FACE_POINTS * 2, FACE_POINTS * 3, FACE_POINTS * 3, 2], id);
    assert.ok(c.uv.every((x) => x >= 0 && x <= 1), id);
  }
  assert.ok(LAYOUT.every((x) => x > 0 && x < 1), "the stored picture covers the whole face");
});

test("a turned, moved and resized face has the same shape", () => {
  const face = Float32Array.from(pointsOf("man-suit").seen);
  const a = 0.4, other = new Float32Array(face.length);
  for (let i = 0; i < face.length; i += 3) {
    const [x, y, z] = [face[i]!, face[i + 1]!, face[i + 2]!];
    other.set([2 * (x * Math.cos(a) + z * Math.sin(a)) + 50, 2 * y - 9, 2 * (z * Math.cos(a) - x * Math.sin(a)) + 7], i);
  }
  const back = align(other, face);
  assert.ok(back.every((x, i) => Math.abs(x - face[i]!) < 1));
  const [one, two] = [shapeOf(face, FACE_UNIT), shapeOf(other, FACE_UNIT)];
  assert.ok(one.every((x, i) => Math.abs(x - two[i]!) <= 2));
});

test("a character wearing its own shape does not move, and a wild shape is held back", () => {
  const own = shapeOffsets("woman-lab", shapeOf(Float32Array.from(pointsOf("woman-lab").seen), FACE_UNIT));
  assert.ok(own.every((x) => Math.abs(x) < 0.05));
  const wild = shapeOffsets("woman-lab", Array.from({ length: FACE_POINTS * 3 }, (_, i) => ((i * 7919) % 8000) - 4000));
  for (let i = 0; i < wild.length; i += 3) assert.ok(Math.hypot(wild[i]!, wild[i + 1]!, wild[i + 2]!) <= 1.501);
});

test("the mesh covers the face without holes, except eyes and mouth", () => {
  const size = 200, hit = new Uint8Array(size * size), at = LAYOUT.map((x) => x * size);
  drawMesh(size, size, at, at, INNER, (p, x, y) => {
    hit[p] = 1;
    assert.ok(Math.abs(x - (p % size) - 0.5) < 0.01 && Math.abs(y - Math.floor(p / size) - 0.5) < 0.01);
  });
  for (const i of [4, 50, 280, 151, 199]) assert.equal(hit[Math.floor(at[i * 2 + 1]!) * size + Math.floor(at[i * 2]!)], 1);
  assert.equal(TRIANGLES.length, 852 * 3);
});

test("a scan carries the guest's colour to the face and the neck, not to clothes", () => {
  const seen = pointsOf("man-shirt").seen, points = new Float32Array(FACE_POINTS * 3);
  // The detector's own scale: 10000 = the picture's width; y was stored upwards.
  for (let i = 0; i < points.length; i += 3) points.set([(seen[i]! / 10000) * 400, (-seen[i + 1]! / 10000) * 400, (seen[i + 2]! / 10000) * 400], i);
  const { patch, skin } = flatten([{ picture: plain(400, 120, 80, 60), points }], 128);
  assert.ok(Math.abs(skin[0] - 120) < 3 && Math.abs(skin[2] - 60) < 3);
  const head = plain(256, 220, 170, 140);
  // White cloth in a corner that no face covers.
  for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) head.data.set([240, 240, 240], (y * 256 + x) * 4);
  paintHead(head, "man-shirt", patch, skin, [70, 45, 30]);
  assert.ok(Math.abs(pixel(head, 0.5, 0.35)[0]! - 120) < 6, "face");
  assert.ok(Math.abs(pixel(head, 0.5, 0.65)[0]! - 120) < 6, "neck");
  assert.deepEqual(pixel(head, 0.02, 0.02), [240, 240, 240]);
});
