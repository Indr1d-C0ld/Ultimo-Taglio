import type { Quality } from "./settings";

/**
 * Picks the picture quality the machine can carry. It is handed the frame rate of one short
 * window at a time and answers with the level to use. It knows nothing about the scene or the
 * browser, so that the tests can play a whole evening on a slow laptop in a millisecond.
 */
const ORDER: Quality[] = ["bassa", "media", "alta"];

/** Below this the hand notices, and two windows in a row are enough to act. */
const TIRED = 42;
/** Below this one window is enough. */
const SPENT = 24;
/** From here up the machine is keeping pace. */
const FLUID = 48;
/** Fluid windows before trying a richer picture, and before an old failure is forgiven. */
const STEADY = 3;
const FORGIVE = 20;
const MINUTE = 60_000;

export interface Failure {
  at: number;
  times: number;
}

export interface Judge {
  slow: number;
  fluid: number;
  /** Where a descent began, and how fast it ran there: what the lower levels are measured against. */
  from: { quality: Quality; fps: number } | null;
  /** Lowering the picture did not help, so the picture is not what is slow: hands off until the page is reloaded. */
  settled: boolean;
  /** The level to give back, at the first moment nobody sees it happen. */
  back: Quality | null;
  /** Levels this machine could not carry, and when it last tried. */
  failed: Partial<Record<Quality, Failure>>;
}

export const newJudge = (failed: Judge["failed"] = {}): Judge => ({ slow: 0, fluid: 0, from: null, settled: false, back: null, failed });

export interface Verdict {
  judge: Judge;
  quality: Quality;
  /** The picture was taken down a level: the player has to be told. */
  lighter: boolean;
}

export function judgeWindow(judge: Judge, quality: Quality, fps: number, now: number): Verdict {
  const keep = (patch: Partial<Judge>): Verdict => ({ judge: { ...judge, ...patch }, quality, lighter: false });
  if (judge.settled) return keep({});
  if (fps >= TIRED) {
    const fluid = fps >= FLUID ? judge.fluid + 1 : 0;
    const failed = { ...judge.failed };
    if (fluid >= FORGIVE) delete failed[quality];
    return keep({ slow: 0, fluid, failed, from: fluid >= STEADY ? null : judge.from });
  }
  const slow = judge.slow + (fps < SPENT ? 2 : 1);
  if (slow < 2) return keep({ slow, fluid: 0 });

  const lower = ORDER[ORDER.indexOf(quality) - 1];
  if (lower) {
    const failed = { ...judge.failed, [quality]: { at: now, times: (judge.failed[quality]?.times ?? 0) + 1 } };
    return { judge: { slow: 0, fluid: 0, from: judge.from ?? { quality, fps }, settled: false, back: null, failed }, quality: lower, lighter: true };
  }
  // Bottom of the ladder and still slow. If coming down gained next to nothing, a browser on power
  // saving or a busy machine is to blame: the picture was taken away for no gain and is to be given back.
  if (judge.from && fps < judge.from.fps * 1.2) return keep({ ...newJudge(), settled: true, back: judge.from.quality });
  return keep({ slow: 2, fluid: 0 });
}

/** How long to leave a level alone after it failed: ten minutes, then four times as long each time, up to a week. */
export const waitAfter = (times: number) => Math.min(10 * MINUTE * 4 ** (times - 1), 7 * 24 * 60 * MINUTE);

/** Asked only when a change of picture goes unseen, in the lobby or behind the slate: is a richer one worth a try? */
export function mayLift(judge: Judge, quality: Quality, now: number): Quality | null {
  if (judge.back) return judge.back === quality ? null : judge.back;
  const upper = ORDER[ORDER.indexOf(quality) + 1];
  if (!upper || judge.settled || judge.fluid < STEADY) return null;
  const failure = judge.failed[upper];
  return failure && now - failure.at < waitAfter(failure.times) ? null : upper;
}

/** Frame rate over a window of frame times, leaving out the few worst: a hiccup is not a slow machine. */
export function steadyRate(gaps: number[]): number {
  if (!gaps.length) return 0;
  const kept = [...gaps].sort((a, b) => a - b).slice(0, Math.max(1, Math.ceil(gaps.length * 0.95)));
  return 1000 / (kept.reduce((sum, g) => sum + g, 0) / kept.length);
}

const KEY = "ultimo-taglio-fluidita";

export function loadFailures(): Judge["failed"] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as unknown;
    const out: Judge["failed"] = {};
    for (const q of ORDER) {
      const f = (raw as Record<string, Partial<Failure>> | null)?.[q];
      if (f && Number.isFinite(f.at) && Number.isFinite(f.times) && f.times! >= 1) out[q] = { at: f.at!, times: Math.min(20, Math.floor(f.times!)) };
    }
    return out;
  } catch {
    return {};
  }
}

export function storeFailures(failed: Judge["failed"]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(failed));
  } catch {
    // Nothing lost: the next visit starts from the stored quality anyway.
  }
}

/** The rate on show in the control room. Written by the frame loop, read when somebody looks. */
export const meter = { fps: 0 };
