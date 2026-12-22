/** Preferences of this browser: volumes, picture quality, comfort. Not part of a performer's profile. */
export type Quality = "alta" | "media" | "bassa";

export interface Settings {
  /** 0–1, each multiplied by the master. */
  master: number;
  sfx: number;
  score: number;
  voice: number;
  quality: Quality;
  /** Camera shake and tremor of the hand. */
  shake: boolean;
}

export const DEFAULTS: Settings = { master: 0.8, sfx: 1, score: 0.8, voice: 0.9, quality: "alta", shake: true };
const KEY = "ultimo-taglio-regia";

const level = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback);

/** Accepts whatever was stored and returns something usable: unknown or damaged fields fall back. */
export function cleanSettings(raw: unknown): Settings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<Settings>;
  return {
    master: level(r.master, DEFAULTS.master),
    sfx: level(r.sfx, DEFAULTS.sfx),
    score: level(r.score, DEFAULTS.score),
    voice: level(r.voice, DEFAULTS.voice),
    quality: r.quality === "media" || r.quality === "bassa" ? r.quality : "alta",
    shake: typeof r.shake === "boolean" ? r.shake : DEFAULTS.shake,
  };
}

export function loadSettings(): Settings {
  try {
    return cleanSettings(JSON.parse(localStorage.getItem(KEY) ?? "null"));
  } catch {
    return { ...DEFAULTS };
  }
}

export function storeSettings(s: Settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // A preference that cannot be saved still applies for this session.
  }
}
