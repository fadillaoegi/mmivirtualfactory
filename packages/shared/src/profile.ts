import { z } from "zod";
import { l, type L } from "./i18n";

export const NAME_MIN = 2;
export const NAME_MAX = 20;

// Starts with a letter or number; then letters, numbers, combining marks, space and - _ . '
const NAME_PATTERN = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} _.'-]*$/u;

export type Result<T> = { ok: true; value: T } | { ok: false; message: L };

/** NFC-normalise, collapse any whitespace run to one space, trim. */
export function normalizeName(raw: string): string {
  return raw.normalize("NFC").replace(/\s+/gu, " ").trim();
}

export function validateName(raw: unknown): Result<string> {
  if (typeof raw !== "string") return { ok: false, message: l("Masukkan nama dulu.", "Please enter a name.") };
  if (raw.length > 200) return { ok: false, message: l(`Nama maksimal ${NAME_MAX} karakter.`, `Name can be at most ${NAME_MAX} characters.`) };
  const name = normalizeName(raw);
  const length = Array.from(name).length;
  if (length === 0) return { ok: false, message: l("Masukkan nama dulu.", "Please enter a name.") };
  if (length < NAME_MIN) return { ok: false, message: l(`Nama minimal ${NAME_MIN} karakter.`, `Name must be at least ${NAME_MIN} characters.`) };
  if (length > NAME_MAX) return { ok: false, message: l(`Nama maksimal ${NAME_MAX} karakter.`, `Name can be at most ${NAME_MAX} characters.`) };
  if (!NAME_PATTERN.test(name)) {
    return {
      ok: false,
      message: l(
        "Nama boleh berisi huruf, angka, spasi dan - _ . ' serta diawali huruf atau angka.",
        "Names can use letters, numbers, spaces and - _ . ' and must start with a letter or number.",
      ),
    };
  }
  return { ok: true, value: name };
}

/** Brand-friendly palette used for clothes, hijab and accents (brand green #435c10 first). */
export const COLORS = {
  moss: "#435c10",
  olive: "#7a942e",
  gold: "#fbbc34",
  sage: "#8fae8b",
  teal: "#2f8f8a",
  navy: "#27365e",
  terra: "#c96f4a",
  cream: "#f4ead8",
  charcoal: "#3b3a40",
  white: "#f7f7f5",
} as const;
export type ColorId = keyof typeof COLORS;
export const COLOR_IDS = Object.keys(COLORS) as [ColorId, ...ColorId[]];

export const SKINS = {
  porcelain: "#f6d7c3",
  light: "#eac0a0",
  tan: "#c98d63",
  brown: "#9a6440",
  deep: "#5e3a26",
} as const;
export type SkinId = keyof typeof SKINS;
export const SKIN_IDS = Object.keys(SKINS) as [SkinId, ...SkinId[]];

export const GENDERS = ["female", "male"] as const;
export type Gender = (typeof GENDERS)[number];
export const GENDER_LABELS: Record<Gender, L> = {
  female: l("Perempuan", "Female"),
  male: l("Laki-laki", "Male"),
};

export const HAIRS = ["short", "long", "bun", "hijab", "curly", "bald"] as const;
export const OUTFITS = ["labcoat", "uniform", "blazer", "casual", "apron"] as const;
export const ACCESSORIES = ["none", "glasses", "hairnet", "headset", "hardhat"] as const;
export type Hair = (typeof HAIRS)[number];
export type Outfit = (typeof OUTFITS)[number];
export type Accessory = (typeof ACCESSORIES)[number];

export const HAIR_LABELS: Record<Hair, L> = {
  short: l("Pendek", "Short"),
  long: l("Panjang", "Long"),
  bun: l("Cepol", "Bun"),
  hijab: l("Hijab", "Hijab"),
  curly: l("Keriting", "Curly"),
  bald: l("Plontos", "Bald"),
};
export const OUTFIT_LABELS: Record<Outfit, L> = {
  labcoat: l("Jas Lab", "Lab Coat"),
  uniform: l("Seragam Produksi", "Production Uniform"),
  blazer: l("Blazer", "Blazer"),
  casual: l("Kasual", "Casual"),
  apron: l("Apron", "Apron"),
};
export const ACCESSORY_LABELS: Record<Accessory, L> = {
  none: l("Tanpa", "None"),
  glasses: l("Kacamata", "Glasses"),
  hairnet: l("Hairnet", "Hairnet"),
  headset: l("Headset", "Headset"),
  hardhat: l("Helm Safety", "Hard Hat"),
};

/** Finished people of the realistic look; `look` is the closest drawn avatar, for the standard look. */
export const CHARACTER_IDS = [
  "woman-hijab", "woman-casual", "woman-suit", "woman-lab", "woman-worker",
  "man-shirt", "man-jacket", "man-kurta", "man-suit", "man-lab", "man-hygiene", "man-worker",
] as const;
export type CharacterId = (typeof CHARACTER_IDS)[number];

export const lookSchema = z.strictObject({
  // Default keeps looks saved before the gender option existed valid.
  gender: z.enum(GENDERS).default("female"),
  skin: z.enum(SKIN_IDS),
  hair: z.enum(HAIRS),
  outfit: z.enum(OUTFITS),
  accessory: z.enum(ACCESSORIES),
  color: z.enum(COLOR_IDS),
  /** Set when a guest picked a finished person; otherwise the closest one is derived. */
  character: z.enum(CHARACTER_IDS).optional(),
  /** The guest's own scanned face. Set by the server only; what a client sends here is ignored. */
  face: z.uuid().optional(),
});
export type Look = z.infer<typeof lookSchema>;

export const CHARACTERS: Record<CharacterId, { name: L; look: Look }> = {
  "woman-hijab": { name: l("Hijab", "Hijab"), look: { gender: "female", skin: "light", hair: "hijab", outfit: "casual", accessory: "none", color: "olive" } },
  "woman-casual": { name: l("Kasual", "Casual"), look: { gender: "female", skin: "light", hair: "long", outfit: "casual", accessory: "none", color: "cream" } },
  "woman-suit": { name: l("Blazer", "Blazer"), look: { gender: "female", skin: "light", hair: "bun", outfit: "blazer", accessory: "none", color: "charcoal" } },
  "woman-lab": { name: l("Seragam Lab", "Lab Uniform"), look: { gender: "female", skin: "tan", hair: "bun", outfit: "labcoat", accessory: "none", color: "white" } },
  "woman-worker": { name: l("Produksi", "Production"), look: { gender: "female", skin: "light", hair: "short", outfit: "uniform", accessory: "hardhat", color: "navy" } },
  "man-shirt": { name: l("Kemeja", "Shirt"), look: { gender: "male", skin: "tan", hair: "short", outfit: "casual", accessory: "none", color: "teal" } },
  "man-jacket": { name: l("Jaket", "Jacket"), look: { gender: "male", skin: "light", hair: "short", outfit: "casual", accessory: "none", color: "terra" } },
  "man-kurta": { name: l("Koko & Peci", "Koko & Cap"), look: { gender: "male", skin: "brown", hair: "bald", outfit: "casual", accessory: "none", color: "white" } },
  "man-suit": { name: l("Jas", "Suit"), look: { gender: "male", skin: "light", hair: "short", outfit: "blazer", accessory: "none", color: "charcoal" } },
  "man-lab": { name: l("Jas Lab", "Lab Coat"), look: { gender: "male", skin: "tan", hair: "short", outfit: "labcoat", accessory: "none", color: "white" } },
  "man-hygiene": { name: l("Masker & Hairnet", "Mask & Hairnet"), look: { gender: "male", skin: "tan", hair: "short", outfit: "apron", accessory: "hairnet", color: "sage" } },
  "man-worker": { name: l("Produksi", "Production"), look: { gender: "male", skin: "brown", hair: "short", outfit: "uniform", accessory: "hardhat", color: "navy" } },
};

/** The finished person a look stands for: the picked one, or the closest match. */
export function characterFor(look: Look): CharacterId {
  if (look.character) return look.character;
  const score = (id: CharacterId) => {
    const c = CHARACTERS[id].look;
    return (c.gender === look.gender ? 16 : 0) + ((c.hair === "hijab") === (look.hair === "hijab") ? 8 : 0) + (c.accessory === look.accessory ? 4 : 0) + (c.outfit === look.outfit ? 3 : 0) + (c.hair === look.hair ? 1 : 0) + (c.color === look.color ? 0.5 : 0);
  };
  return CHARACTER_IDS.reduce((best, id) => (score(id) > score(best) ? id : best));
}

export const DEFAULT_LOOK: Look = {
  gender: "female",
  skin: "light",
  hair: "hijab",
  outfit: "labcoat",
  accessory: "none",
  color: "moss",
};

export function randomLook(rng: () => number = Math.random): Look {
  const pick = <T>(items: readonly T[]): T => items[Math.floor(rng() * items.length) % items.length] as T;
  return {
    gender: pick(GENDERS),
    skin: pick(SKIN_IDS),
    hair: pick(HAIRS),
    outfit: pick(OUTFITS),
    accessory: pick(ACCESSORIES),
    color: pick(COLOR_IDS),
  };
}

export interface Profile {
  name: string;
  look: Look;
}

export type ProfileInputResult = { ok: true; value: Profile } | { ok: false; field: "name" | "look" | "body"; message: L };

/** Validates an untrusted `{ name, look }` request body. */
/** Default number of days without a visit after which a guest's profile is deleted. */
export const GUEST_RETENTION_DAYS = 90;

export function parseProfileInput(body: unknown): ProfileInputResult {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return { ok: false, field: "body", message: l("Format data tidak valid.", "Invalid request body.") };
  }
  const record = body as Record<string, unknown>;
  const name = validateName(record["name"]);
  if (!name.ok) return { ok: false, field: "name", message: name.message };
  const look = lookSchema.safeParse(record["look"]);
  if (!look.success) return { ok: false, field: "look", message: l("Pilihan tampilan tidak tersedia.", "That look is not available.") };
  // Whose face it is, is never up to the client.
  const { face: _, ...own } = look.data;
  return { ok: true, value: { name: name.value, look: own } };
}
