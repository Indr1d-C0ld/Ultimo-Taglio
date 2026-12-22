import { EN } from "./en";

/**
 * Two languages. Sentences are written in Italian where they are used and looked up here;
 * the English ones live in `en.ts`, keyed by the Italian. `{0}`, `{1}`… are filled from the
 * arguments, so a translation is free to move them around.
 */
export type Lang = "it" | "en";

let current: Lang = "it";
export const lang = (): Lang => current;
export function setLang(next: Lang) {
  current = next;
}

/** For numbers and dates. */
export const locale = () => (current === "en" ? "en-GB" : "it-IT");

export function t(text: string, ...args: (string | number)[]): string {
  const pattern = current === "en" ? (EN[text] ?? text) : text;
  return args.length ? pattern.replace(/\{(\d)\}/g, (_, i: string) => String(args[Number(i)] ?? "")) : pattern;
}

/**
 * Tables of text are built once, when the module loads, before anybody has picked a language.
 * This turns their strings into getters that translate at the moment they are read. With
 * `keys`, only the properties so named are text: ids and seeds stay as they are.
 */
export function localized<T extends object>(data: T, keys?: readonly string[], within = false): T {
  for (const [key, value] of Object.entries(data)) {
    const text = within || !keys || keys.includes(key);
    if (typeof value === "string" && text) Object.defineProperty(data, key, { enumerable: true, configurable: true, get: () => t(value) });
    else if (value && typeof value === "object") localized(value as object, keys, !!keys && keys.includes(key));
  }
  return data;
}

const KEY = "ultimo-taglio-lingua";

/** An explicit `?lang=` wins, then the last choice made here, then the browser's own language. */
export function firstLang(search: string, stored: string | null, browser: string): Lang {
  const asked = new URLSearchParams(search).get("lang");
  if (asked === "it" || asked === "en") return asked;
  if (stored === "it" || stored === "en") return stored;
  return browser.toLowerCase().startsWith("it") ? "it" : "en";
}

export function loadLang(): Lang {
  // No page, no browser: the tests. They read Italian unless they ask otherwise.
  if (typeof window === "undefined") return "it";
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(KEY);
  } catch {
    // Blocked storage: the browser's language decides every time.
  }
  return firstLang(location.search, stored, navigator.language ?? "");
}

export function storeLang(next: Lang) {
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // The choice still holds for this session.
  }
}
