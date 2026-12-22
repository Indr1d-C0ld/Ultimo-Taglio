/** Preferences of this browser: volumes, picture quality, comfort. Not part of a performer's profile. */
export type Quality = "alta" | "media" | "bassa";

export interface Settings {
  /** 0–1, each multiplied by the master. */
  master: number;
  sfx: number;
  score: number;
  voice: number;
  /** The studio around the bench: air, lamps, somebody moving a cable. */
  ambience: number;
  /** The level in use, whoever chose it. */
  quality: Quality;
  /** The game picks the level by itself, watching the frame rate. */
  auto: boolean;
  /** Camera shake and tremor of the hand. */
  shake: boolean;
}

export const DEFAULTS: Settings = { master: 0.8, sfx: 1, score: 0.8, voice: 0.9, ambience: 0.8, quality: "alta", auto: true, shake: true };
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
    ambience: level(r.ambience, DEFAULTS.ambience),
    quality: r.quality === "media" || r.quality === "bassa" ? r.quality : "alta",
    // Before there was an automatic level, anything but the default had been picked by hand.
    auto: typeof r.auto === "boolean" ? r.auto : r.quality !== "media" && r.quality !== "bassa",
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
