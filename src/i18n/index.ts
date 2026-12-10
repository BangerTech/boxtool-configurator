import { de } from "./de";
import { en } from "./en";

export type Lang = "de" | "en";
export type Key = keyof typeof de;
export type Vars = Record<string, string | number>;
export type T = (key: Key, vars?: Vars) => string;

/** Further languages: add a dictionary with the same keys and list it here. */
const DICTIONARIES: Record<Lang, Record<Key, string>> = { de, en };
export const LANGS: Lang[] = ["de", "en"];
export const LOCALE: Record<Lang, string> = { de: "de-DE", en: "en-GB" };

export function translate(lang: Lang, key: Key, vars?: Vars) {
  const text = DICTIONARIES[lang]?.[key] ?? de[key];
  return vars ? text.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? `{${name}}`)) : text;
}

export function detectLang(locale?: string): Lang {
  const wanted = (locale || (typeof navigator !== "undefined" ? navigator.language : "") || "de").slice(0, 2).toLowerCase();
  return (LANGS as string[]).includes(wanted) ? (wanted as Lang) : "de";
}
