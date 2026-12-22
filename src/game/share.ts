import { locale, t } from "./i18n";
import { MODIFIERS } from "./campaign";
import { DIFFICULTY_COPY } from "./catalog";
import { formatClock } from "./logic";
import { GRADES, type RunRecord } from "./stats";
import type { Difficulty, Modifier } from "./types";

/** A scene somebody else can shoot: same seed, same part, same rules. */
export interface Challenge {
  seed: string;
  difficulty: Difficulty;
  mods: Modifier[];
}

export function challengeUrl(base: string, c: Challenge): string {
  const q = new URLSearchParams({ seme: c.seed, parte: c.difficulty });
  if (c.mods.length) q.set("regole", c.mods.join("."));
  return `${base}?${q}`;
}

/** Reads a challenge off a page address. Anything unknown or malformed is dropped. */
export function parseChallenge(search: string): Challenge | null {
  const q = new URLSearchParams(search);
  const seed = (q.get("seme") ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
  if (!seed) return null;
  const part = q.get("parte");
  const difficulty: Difficulty = part === "comparsa" || part === "protagonista" ? part : "caratterista";
  const mods = [...new Set((q.get("regole") ?? "").split("."))].filter((m): m is Modifier => Object.hasOwn(MODIFIERS, m));
  // The two prompter rules exclude each other.
  return { seed, difficulty, mods: mods.includes("suggeritore-gratis") ? mods.filter((m) => m !== "suggeritore-muto") : mods };
}

/** A finished take in four lines, to paste wherever: how it went, never how it was solved. */
export function shareText(run: RunRecord, base: string): string {
  const what = run.daily ? t("Scena del giorno {0}", run.daily.split("-").reverse().join("/")) : t("Seme {0}", run.seed);
  const end = run.outcome === "safe" ? t("✂️ Disinnescato con {0} sul display", formatClock(run.left)) : run.outcome === "boom" ? t("💥 Fine rullo dopo {0}", formatClock(run.elapsed)) : t("🎬 Scena abbandonata");
  const lines = [t("ULTIMO TAGLIO · {0} · {1}", what, DIFFICULTY_COPY[run.difficulty]!.label), end];
  if (run.outcome === "safe") lines.push(`${GRADES[run.grade].label}${run.mode === "ripresa" ? t(" · {0} punti", run.score.toLocaleString(locale())) : t(" · prova generale")}`);
  // A link of a long take runs on a clock of its own: the seed alone would not be the same scene.
  lines.push(run.chain ? base : challengeUrl(base, { seed: run.seed, difficulty: run.difficulty, mods: (run.mods ?? []) as Modifier[] }));
  return lines.join("\n");
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers and plain http: the selection trick still works there.
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.append(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}

/** Address of this page without query: where a shared link should lead. */
export const pageUrl = () => (typeof location === "undefined" ? "" : `${location.origin}${location.pathname}`);
