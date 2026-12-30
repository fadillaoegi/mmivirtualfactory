import assert from "node:assert/strict";
import { test } from "node:test";
import { FACE_POINTS } from "@mmivf/shared";
import type { Reading } from "../src/face/reading";
import { aimOf, angleOf, Ring, TICKS } from "../src/face/ring";
import { Scan } from "../src/face/scan";
import { pointsOf } from "../src/face/warp";

const BOTH = { left: true, right: true };
const ZERO = { yaw: 0, pitch: 0 };
/** Degrees around the screen: 0 is right, 90 is down. */
const towards = (degrees: number, strength = 1.2) => ({ angle: (degrees * Math.PI) / 180, strength });
const lit = (ring: Ring, degrees: number) => ring.lit[Math.round((degrees / 360) * TICKS) % TICKS] === 1;

test("the ring follows the mirror: a turn to the guest's own left is on the left", () => {
  const angle = (yaw: number, pitch: number) => Math.round((aimOf(yaw, pitch, ZERO).angle * 180) / Math.PI);
  assert.deepEqual([angle(20, 0), angle(-20, 0), angle(0, 12), angle(0, -12)], [180, 0, 90, 270]);
  assert.equal(aimOf(5, 4, { yaw: 5, pitch: 4 }).strength, 0, "measured from the guest's own front position");
});

test("only a real turn lights lines, and a fast one leaves no gaps", () => {
  const ring = new Ring();
  assert.equal(ring.sweep(towards(90, 0.8), BOTH), 0);
  ring.sweep(towards(90), BOTH);
  ring.sweep(towards(130), BOTH);
  assert.ok([90, 100, 110, 120, 130].every((d) => lit(ring, d)));
  assert.ok(!lit(ring, 270));
  for (let d = 130; d <= 450; d += 20) ring.sweep(towards(d % 360), BOTH);
  assert.equal(ring.progress, 1);
  assert.equal(ring.missing(), null);
});

test("a jump across the ring does not light the lines in between", () => {
  const ring = new Ring();
  ring.sweep(towards(90), BOTH);
  ring.sweep(towards(270), BOTH);
  assert.ok(!lit(ring, 180) && !lit(ring, 0));
});

test("left and right wait for their side picture", () => {
  const ring = new Ring();
  for (let d = 0; d <= 360; d += 10) ring.sweep(towards(d % 360), { left: false, right: true });
  assert.ok(!lit(ring, 180) && lit(ring, 0) && ring.progress < 1);
  assert.equal(ring.missing(), "left");
});

const W = 800, H = 800;
const picture = { width: W, height: H, getContext: () => ({ getImageData: () => ({ data: new Uint8ClampedArray(W * H * 4).fill(140), width: W, height: H }) }) } as unknown as HTMLCanvasElement;
/** A face of the given height in the middle of the picture. */
function reading(yaw = 0, pitch = 0, size = 0.6, faces = 1): Reading {
  const seen = pointsOf("man-shirt").seen, points = new Float32Array(FACE_POINTS * 3);
  const by = (size * H) / Math.abs(seen[10 * 3 + 1]! - seen[152 * 3 + 1]!);
  const cx = (seen[234 * 3]! + seen[454 * 3]!) / 2, cy = (seen[10 * 3 + 1]! + seen[152 * 3 + 1]!) / 2;
  for (let i = 0; i < points.length; i += 3) points.set([W / 2 + (seen[i]! - cx) * by, H / 2 - (seen[i + 1]! - cy) * by, seen[i + 2]! * by], i);
  return { faces, points, yaw, pitch, blink: 0, mouth: 0 };
}
/** A scan whose front picture is taken; returns the time too. */
function started(): [Scan, number] {
  const scan = new Scan();
  let now = 0;
  while (!scan.front && now < 3000) scan.see(reading(), picture, (now += 40));
  assert.ok(scan.front);
  return [scan, now];
}

test("hints say what is wrong before the front picture", () => {
  const hint = (r: Reading) => {
    const scan = new Scan();
    scan.see(r, picture, 0);
    assert.equal(scan.front, null);
    return scan.hint;
  };
  assert.deepEqual(
    [hint(reading(0, 0, 0.6, 0)), hint(reading(0, 0, 0.6, 2)), hint(reading(0, 0, 0.25)), hint(reading(0, 0, 0.95)), hint(reading(15)), hint({ ...reading(), blink: 0.9 }), hint(reading())],
    ["none", "many", "closer", "back", "straight", "eyes", "hold"],
  );
});

test("a circle with the head completes the scan with both side pictures", () => {
  const [scan, from] = started();
  let now = from;
  for (let i = 0; i <= 130; i++) {
    const a = (i / 120) * 2 * Math.PI;
    scan.see(reading(27 * Math.cos(a), 14 * Math.sin(a)), picture, (now += 40));
  }
  assert.ok(scan.complete);
  assert.equal(scan.sides.length, 2);
});

test("someone who stops moving gets a direction, and may finish with the front only", () => {
  const [scan, from] = started();
  assert.equal(scan.hint, "circle");
  scan.see(reading(), picture, from + 3000);
  assert.equal(scan.hint, "left");
  assert.deepEqual([scan.complete, scan.sides.length], [false, 0]);
});
