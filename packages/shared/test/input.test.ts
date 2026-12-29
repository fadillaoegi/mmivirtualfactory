import { describe, expect, it } from "vitest";
import { CHARACTER_IDS, CHARACTERS, characterFor, DEFAULT_LOOK, parseClientMessage, parseProfileInput, randomLook, validateChat, validateName } from "../src/index";

describe("names", () => {
  it("accepts normal names and trims whitespace", () => {
    expect(validateName("  Siti   Aisyah ")).toEqual({ ok: true, value: "Siti Aisyah" });
  });
  it("rejects too short, too long and odd characters", () => {
    expect(validateName("A").ok).toBe(false);
    expect(validateName("x".repeat(21)).ok).toBe(false);
    expect(validateName("<script>").ok).toBe(false);
    expect(validateName(42).ok).toBe(false);
  });
});

describe("finished people", () => {
  it("keeps the picked person and rejects unknown ones", () => {
    const picked = parseProfileInput({ name: "Budi", look: { ...DEFAULT_LOOK, character: "man-kurta" } });
    expect(picked.ok && characterFor(picked.value.look)).toBe("man-kurta");
    expect(parseProfileInput({ name: "Budi", look: { ...DEFAULT_LOOK, character: "robot" } }).ok).toBe(false);
  });
  it("derives a person from a look saved without one", () => {
    for (const id of CHARACTER_IDS) expect(characterFor(CHARACTERS[id].look)).toBe(id);
    expect(characterFor(DEFAULT_LOOK)).toBe("woman-hijab");
  });
});

describe("profiles", () => {
  it("accepts a valid look", () => {
    expect(parseProfileInput({ name: "Budi", look: DEFAULT_LOOK }).ok).toBe(true);
    expect(parseProfileInput({ name: "Budi", look: randomLook(() => 0.42) }).ok).toBe(true);
  });
  it("rejects unknown options and extra keys", () => {
    expect(parseProfileInput({ name: "Budi", look: { ...DEFAULT_LOOK, hair: "mohawk" } }).ok).toBe(false);
    expect(parseProfileInput({ name: "Budi", look: { ...DEFAULT_LOOK, admin: true } }).ok).toBe(false);
    expect(parseProfileInput(null).ok).toBe(false);
  });
});

describe("chat", () => {
  it("strips control and bidi characters", () => {
    expect(validateChat("halo‮ dunia\u0007")).toEqual({ ok: true, value: "halo dunia" });
  });
  it("rejects empty and overlong messages", () => {
    expect(validateChat("   ").ok).toBe(false);
    expect(validateChat("a".repeat(201)).ok).toBe(false);
  });
});

describe("client messages", () => {
  it("parses moves, chat and floor changes", () => {
    expect(parseClientMessage(JSON.stringify({ t: "move", x: 1, z: 2, ry: 0, e: 3 })).ok).toBe(true);
    expect(parseClientMessage(JSON.stringify({ t: "chat", text: "hi" })).ok).toBe(true);
    expect(parseClientMessage(JSON.stringify({ t: "floor", floor: 4 })).ok).toBe(true);
  });
  it("rejects bad frames", () => {
    expect(parseClientMessage("{").ok).toBe(false);
    expect(parseClientMessage(JSON.stringify({ t: "floor", floor: 5 })).ok).toBe(false);
    expect(parseClientMessage(JSON.stringify({ t: "move", x: 1, z: 2, ry: 0, extra: 1 })).ok).toBe(false);
    expect(parseClientMessage("x".repeat(5000)).ok).toBe(false);
  });
});
