/**
 * Prepares the photographic surfaces of the realistic look.
 *
 *   node tools/surfaces.mjs <folder with Poly Haven JPGs: <asset>_{color,normal,rough}.jpg>
 *
 * Photos (Poly Haven, CC0) are evened out to near white, so parts keep the colour given in code,
 * like the procedural maps in `surfaces.tsx`. The marbles are computed here. Needs ImageMagick.
 * Output: public/surfaces/.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, statSync } from "node:fs";
import { join } from "node:path";

const source = process.argv[2];
if (!source) throw new Error("usage: node tools/surfaces.mjs <photo folder>");
const out = join(import.meta.dirname, "../public/surfaces");
mkdirSync(out, { recursive: true });
const magick = (args, input) => execFileSync("magick", args, { input, maxBuffer: 1 << 28 });
const kb = (f) => `${f} ${Math.round(statSync(join(out, f)).size / 1024)} KB`;

const PHOTOS = {
  walnut: "european_walnut_veneer_04", plaster: "plastered_wall_04", leather: "leather_white",
  concrete: "smooth_concrete_floor", cement: "concrete_wall_008", sheet: "box_profile_metal_sheet", epoxy: "painted_concrete_02",
  deck: "wood_floor_deck", grass: "leafy_grass", soil: "farm_soil", maple: "white_maple_veneer",
};
/** Busy, small-scale photos compress badly and are only seen at their own size. */
const SMALL = ["grass", "soil"];
/** Strongly coloured, contrasty photos: evening out each channel would tear them apart, so they are
 *  mostly greyed first and kept darker, which also keeps the gaps between boards dark. */
const CALM = ["deck"];
for (const [name, asset] of Object.entries(PHOTOS)) {
  const size = SMALL.includes(name) ? "512x512" : "1024x1024";
  const file = (k) => join(source, `${asset}_${k}.jpg`);
  const calm = CALM.includes(name) ? ["-modulate", "100,28"] : [];
  const mean = magick([file("color"), "-colorspace", "sRGB", ...calm, "-resize", "1x1!", "-format", "%[fx:u.r] %[fx:u.g] %[fx:u.b]", "info:"]).toString().split(" ").map(Number);
  const level = (v) => String((calm.length ? 0.62 : 0.86) / v);
  magick([file("color"), "-resize", size, ...calm, "-channel", "R", "-evaluate", "multiply", level(mean[0]), "-channel", "G", "-evaluate", "multiply", level(mean[1]), "-channel", "B", "-evaluate", "multiply", level(mean[2]), "+channel", "-quality", "80", join(out, `${name}.webp`)]);
  magick([file("normal"), "-resize", size, "-quality", "82", join(out, `${name}-n.webp`)]);
  magick([file("rough"), "-colorspace", "Gray", "-resize", "512x512", "-quality", "78", join(out, `${name}-r.webp`)]);
  console.log(kb(`${name}.webp`), kb(`${name}-n.webp`), kb(`${name}-r.webp`));
}

// ---- the view from the roof (tone-mapped 8K panorama). Guests only ever look north, so the sharp
// image covers 200 degrees around it; a small full panorama fills the rest and lights the roof.
{
  const sky = join(source, "sunset_jhbcentral_ldr.jpg");
  // A company's sign on one tower is covered with a clean piece of the same panel.
  const clean = ["(", "+clone", "-crop", "54x21+4334+1645", "+repage", ")", "-geometry", "+4389+1645", "-composite"];
  const px = 8192 / 360, north = 740 / 1500 * 8192, roll = `+${Math.round(4096 - north)}+0`;
  magick([sky, ...clean, "-roll", roll, "-crop", `${Math.round(200 * px)}x${Math.round(100 * px)}+${Math.round(4096 - 100 * px)}+${Math.round(20 * px)}`, "+repage", "-resize", "4096x2048!", "-quality", "74", join(out, "city.webp")]);
  magick([sky, ...clean, "-roll", roll, "-resize", "1024x512!", "-quality", "80", join(out, "city-all.webp")]);
  console.log(kb("city.webp"), kb("city-all.webp"));
}

// ---- marble: ridged noise, bent by more noise, gives veins that branch, thin out and vanish
const hash = (x, y, s) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const ease = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const noise = (x, y, s) => {
  const i = Math.floor(x), j = Math.floor(y), u = ease(x - i), v = ease(y - j);
  return (hash(i, j, s) * (1 - u) + hash(i + 1, j, s) * u) * (1 - v) + (hash(i, j + 1, s) * (1 - u) + hash(i + 1, j + 1, s) * u) * v;
};
const fbm = (x, y, s, n) => {
  let sum = 0, amp = 0.5, total = 0;
  for (let k = 0; k < n; k++, x *= 2.03, y *= 2.03, amp *= 0.5) {
    sum += amp * noise(x, y, s + k);
    total += amp;
  }
  return sum / total;
};
/** Vein strength at a point in metres. `f` veins per metre, `w` relative width. */
const vein = (x, y, s, f, w, bend) => {
  const bx = fbm(x * 1.1, y * 1.1, s + 20, 5) - 0.5, by = fbm(x * 1.1, y * 1.1, s + 40, 5) - 0.5;
  // Stretched along a diagonal: veins share a rough direction.
  const px = (x * 0.8 + y * 0.6 + bx * bend) * f, py = (y * 0.8 - x * 0.6 + by * bend) * f * 0.42;
  const d = Math.abs(noise(px, py, s) - 0.5) * 2;
  const swell = fbm(x * 1.7, y * 1.7, s + 60, 3);
  const width = w * Math.max(0, swell * 2.4 - 0.75);
  return width <= 0 ? 0 : Math.max(0, 1 - d / width) ** 1.6;
};
const mix = (a, b, t) => a + (b - a) * t;

/** `slabs` × `slabs` polished slabs of `metres` each, every one cut from a different spot of the block. */
function marble(name, size, slabs, metres, shade) {
  const data = Buffer.alloc(size * size * 3);
  const per = size / slabs;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const sx = Math.floor(x / per), sy = Math.floor(y / per);
      const u = (x / per - sx) * metres, v = (y / per - sy) * metres;
      const ox = hash(sx, sy, 7) * 90 + 10, oy = hash(sx, sy, 8) * 90 + 10;
      const edge = Math.min(x - sx * per, y - sy * per, (sx + 1) * per - 1 - x, (sy + 1) * per - 1 - y);
      const c = shade(u + ox, v + oy);
      const joint = slabs > 1 && edge < 1 ? 0.45 : 1;
      for (let k = 0; k < 3; k++) data[(y * size + x) * 3 + k] = Math.max(0, Math.min(255, c[k] * joint));
    }
  }
  magick(["-size", `${size}x${size}`, "-depth", "8", "rgb:-", "-quality", "82", join(out, `${name}.webp`)], data);
  console.log(kb(`${name}.webp`));
}
marble("marble-black", 2048, 4, 1.62, (x, y) => {
  const cloud = fbm(x * 1.6, y * 1.6, 100, 5);
  const big = vein(x, y, 1, 0.75, 0.075, 1.5), mid = vein(x + 3, y, 2, 1.7, 0.06, 1.1) * 0.55, fine = vein(x, y + 5, 3, 4.2, 0.07, 0.6) * 0.3;
  const v = Math.min(1, big * 0.95 + mid + fine), base = 13 + (cloud - 0.4) * 26 + noise(x * 60, y * 60, 9) * 4;
  return [mix(base, 214, v), mix(base * 1.01, 212, v), mix(base * 1.04, 206, v)];
});
marble("marble-white", 1024, 1, 2.4, (x, y) => {
  const cloud = fbm(x * 1.2, y * 1.2, 200, 5);
  const big = vein(x, y, 11, 0.7, 0.2, 1.7) * 0.34, mid = vein(x, y + 2, 12, 1.6, 0.12, 1.2) * 0.24;
  const v = big + mid + Math.max(0, cloud - 0.52) * 0.5, base = 240 + noise(x * 70, y * 70, 19) * 3;
  return [mix(base, 118, v), mix(base * 0.995, 117, v), mix(base * 0.98, 116, v)];
});
