/** The two app languages. Indonesian is the default. */
export type Lang = "id" | "en";
export const LANGS: readonly Lang[] = ["id", "en"];

/** A piece of text in both languages. */
export interface L {
  id: string;
  en: string;
}

export const l = (id: string, en: string): L => ({ id, en });

/** Resolves a bilingual (or already-plain) string. */
export function tr(text: L | string, lang: Lang): string {
  return typeof text === "string" ? text : text[lang];
}
