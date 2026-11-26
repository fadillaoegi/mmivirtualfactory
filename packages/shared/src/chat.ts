import { l } from "./i18n";
import type { Result } from "./profile";

export const CHAT_MAX = 200;
export const CHAT_HISTORY = 50;
/** Per-guest chat token bucket: this many messages at once, then one every CHAT_REFILL_SECONDS. */
export const CHAT_BURST = 5;
export const CHAT_REFILL_SECONDS = 2;

export interface ChatMessage {
  id: string;
  /** Sender's public connection ID (chosen by the server). */
  from: string;
  /** Sender's display name when the message was sent. */
  name: string;
  text: string;
  /** Server time, epoch milliseconds. */
  at: number;
}

// Bidirectional overrides/isolates and marks that can visually reorder or spoof text, plus BOM.
const INVISIBLE_OR_BIDI = /[‪-‮⁦-⁩‎‏؜﻿]/gu;
const CONTROL = /\p{Cc}/gu;
// "Zalgo" text: keep at most two combining marks in a row.
const MARK_RUN = /(\p{M}{2})\p{M}+/gu;

export function normalizeChat(raw: string): string {
  return raw
    .normalize("NFC")
    .replace(/\s+/gu, " ")
    .replace(CONTROL, "")
    .replace(INVISIBLE_OR_BIDI, "")
    .replace(MARK_RUN, "$1")
    .trim();
}

export function validateChat(raw: unknown): Result<string> {
  if (typeof raw !== "string") return { ok: false, message: l("Tulis pesan dulu.", "Type a message first.") };
  const text = normalizeChat(raw);
  const length = Array.from(text).length;
  if (length === 0) return { ok: false, message: l("Tulis pesan dulu.", "Type a message first.") };
  if (length > CHAT_MAX) return { ok: false, message: l(`Pesan maksimal ${CHAT_MAX} karakter.`, `Messages can be at most ${CHAT_MAX} characters.`) };
  return { ok: true, value: text };
}
