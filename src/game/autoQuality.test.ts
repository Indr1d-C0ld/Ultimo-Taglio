import { describe, expect, test } from "vitest";
import { judgeWindow, mayLift, newJudge, steadyRate, waitAfter, type Judge } from "./autoQuality";
import { cleanSettings, type Quality } from "./settings";

/** A machine is what it can do at each level. Plays windows of three seconds and tells the levels it went through. */
function evening(machine: Record<Quality, number>, windows: number, start: { quality?: Quality; judge?: Judge; at?: number; lobby?: boolean } = {}) {
  let quality = start.quality ?? "alta";
  let judge = start.judge ?? newJudge();
  let now = start.at ?? 0;
  const path: Quality[] = [quality];
  for (let i = 0; i < windows; i++) {
    now += 3000;
    const v = judgeWindow(judge, quality, machine[quality], now);
    judge = v.judge;
    const next = v.quality !== quality ? v.quality : start.lobby ? (mayLift(judge, quality, now) ?? quality) : quality;
    if (next !== quality) path.push(next);
    quality = next;
  }
  return { quality, judge, now, path };
}

describe("qualità automatica", () => {
  test("una macchina che ce la fa resta dov'è", () => {
    expect(evening({ alta: 60, media: 60, bassa: 60 }, 100).path).toEqual(["alta"]);
    expect(evening({ alta: 45, media: 60, bassa: 60 }, 100).path).toEqual(["alta"]);
  });

  test("una che fatica scende fin dove serve, e non oltre", () => {
    expect(evening({ alta: 30, media: 58, bassa: 60 }, 100).path).toEqual(["alta", "media"]);
    expect(evening({ alta: 9, media: 20, bassa: 55 }, 100).path).toEqual(["alta", "media", "bassa"]);
  });

  test("un singhiozzo non basta, un crollo sì", () => {
    let v = judgeWindow(newJudge(), "alta", 35, 0);
    expect(v.quality).toBe("alta");
    v = judgeWindow(v.judge, "alta", 60, 3000);
    v = judgeWindow(v.judge, "alta", 35, 6000);
    expect(v.quality).toBe("alta");
    expect(judgeWindow(newJudge(), "alta", 15, 0)).toMatchObject({ quality: "media", lighter: true });
  });

  test("se scendere non serve a niente, rende l'immagine appena non si vede e non ci riprova", () => {
    // A browser on power saving draws thirty frames whatever the picture.
    const night = evening({ alta: 30, media: 30, bassa: 30 }, 200, { lobby: true });
    expect(night.path).toEqual(["alta", "media", "bassa", "alta"]);
    expect(night.judge.settled).toBe(true);
    expect(night.judge.failed).toEqual({});
    // On the bench it waits: a change of level stalls the picture, and this one would buy nothing.
    const scene = evening({ alta: 30, media: 30, bassa: 30 }, 200);
    expect(scene.path).toEqual(["alta", "media", "bassa"]);
    expect(mayLift(scene.judge, scene.quality, scene.now)).toBe("alta");
  });

  test("se scendere aiuta, anche poco fluido resta in basso", () => {
    expect(evening({ alta: 14, media: 20, bassa: 33 }, 200, { lobby: true }).quality).toBe("bassa");
  });

  test("risale solo quando non si vede, e sempre più di rado se ricade", () => {
    const weak = { alta: 25, media: 60, bassa: 60 };
    expect(evening(weak, 1000).path).toEqual(["alta", "media"]);
    // Ten hours in the lobby: after 10 minutes, 40, 160 and so on. A handful of tries, not hundreds.
    const tries = evening(weak, 12_000, { lobby: true }).path.filter((q) => q === "alta").length - 1;
    expect(tries).toBeGreaterThanOrEqual(3);
    expect(tries).toBeLessThanOrEqual(4);
    expect(waitAfter(1)).toBe(600_000);
    expect(waitAfter(30)).toBe(7 * 24 * 3600 * 1000);
  });

  test("passato il momento di fatica torna su, e il fallimento si dimentica", () => {
    const busy = evening({ alta: 20, media: 60, bassa: 60 }, 10);
    expect(busy.quality).toBe("media");
    const free = evening({ alta: 60, media: 60, bassa: 60 }, 300, { quality: "media", judge: busy.judge, at: busy.now, lobby: true });
    expect(free.path).toEqual(["media", "alta"]);
    expect(free.judge.failed).toEqual({});
  });

  test("la cadenza ignora i pochi fotogrammi peggiori", () => {
    expect(steadyRate(Array.from({ length: 180 }, (_, i) => (i % 60 === 0 ? 300 : 16.7)))).toBeCloseTo(60, 0);
    expect(steadyRate([])).toBe(0);
  });

  test("chi aveva scelto una qualità a mano la ritrova; gli altri passano all'automatica", () => {
    expect(cleanSettings({ quality: "media" })).toMatchObject({ quality: "media", auto: false });
    expect(cleanSettings({ quality: "alta" })).toMatchObject({ quality: "alta", auto: true });
    expect(cleanSettings({ quality: "alta", auto: false })).toMatchObject({ quality: "alta", auto: false });
    expect(cleanSettings({ quality: "bassa", auto: true })).toMatchObject({ quality: "bassa", auto: true });
  });
});
