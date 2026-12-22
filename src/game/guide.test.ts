import { describe, expect, test } from "vitest";
import { GUIDE, guideStep } from "./guide";
import { initialState, reduce } from "./logic";
import { cleanSettings, DEFAULTS } from "./settings";
import { challengeUrl, parseChallenge, shareText } from "./share";
import { recordOf } from "./stats";
import type { Action, RunState } from "./types";

describe("prova guidata", () => {
  test("chi segue la guida alla lettera arriva al disinnesco senza errori", () => {
    let s: RunState = reduce(initialState(), { type: "start", seed: GUIDE.seed, difficulty: GUIDE.difficulty, mode: "prova" });
    const code = s.bomb!.code;
    const pad = ["", "", "", ""];
    const seen: number[] = [];
    const go = (...actions: Action[]) => actions.forEach((a) => (s = reduce(s, a)));
    for (let guard = 0; guard < 60 && s.phase === "play"; guard++) {
      const step = guideStep(s, pad)!;
      if (seen.at(-1) !== step.n) seen.push(step.n);
      if (step.tool) go({ type: "tool", tool: step.tool });
      if (step.n === 2) go({ type: "pointer-latch" });
      else if (step.n >= 4 && step.n <= 6) pad[step.n - 4] = code[step.n - 4]!;
      else if (step.n === 8 && !step.module) pad[3] = code[3]!;
      else if (step.n === 8) go(...[...code, "OK"].map((key): Action => ({ type: "keypad", key })));
      else if (step.n === 9) {
        const wire = s.bomb!.wires.find((w) => step.posts.includes(w.a) && step.posts.includes(w.b))!;
        go({ type: "pointer-wire", id: wire.id });
      } else go(...step.posts.map((id): Action => ({ type: "pointer-terminal", id })));
    }
    expect(seen).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(s.phase).toBe("safe");
    expect(s.mistakes).toBe(0);
    expect(guideStep(s, pad)).toBeNull();
  });

  test("la scena della guida ha tutto quel che la guida spiega, e una cifra sbagliata rimanda a guardare", () => {
    let s = reduce(initialState(), { type: "start", seed: GUIDE.seed, difficulty: GUIDE.difficulty, mode: "prova" });
    const b = s.bomb!;
    expect(b.archetype).toBe("valigetta");
    expect(b.gates).toMatchObject({ pressure: true, keypad: true, cap: true, receiver: true });
    expect(b.uvSpot).toBe(0);
    s = { ...s, pressureShunted: true, lidOpen: true, capDumped: true };
    const wrong = String((Number(b.code[0]) + 1) % 10);
    expect(guideStep(s, [wrong, "", "", ""])).toMatchObject({ n: 4 });
    expect(guideStep(s, [wrong, "", "", ""])!.text).toContain("non torna");
    // The guide leads to a digit, it does not read it out.
    expect(guideStep(s, ["", "", "", ""])!.text).not.toContain(b.code[0]!);
  });
});

describe("sfide e risultati", () => {
  test("il link di una scena riporta alla stessa scena", () => {
    const c = { seed: "FILM01", difficulty: "protagonista" as const, mods: ["luci-basse" as const, "senza-rete" as const] };
    const url = challengeUrl("https://x.y/z/", c);
    expect(parseChallenge(new URL(url).search)).toEqual(c);
  });

  test("un indirizzo guasto non fa danni", () => {
    expect(parseChallenge("")).toBeNull();
    expect(parseChallenge("?seme=%20%20")).toBeNull();
    expect(parseChallenge("?seme=<b>ciao&parte=re&regole=constructor.luci-basse.luci-basse.boh")).toEqual({ seed: "BCIAO", difficulty: "caratterista", mods: ["luci-basse"] });
    expect(parseChallenge("?seme=A&regole=suggeritore-gratis.suggeritore-muto")!.mods).toEqual(["suggeritore-gratis"]);
  });

  test("il testo del risultato dice com'è andata e non come si risolve", () => {
    const s = reduce(initialState(), { type: "start", seed: "SFIDA7", difficulty: "caratterista", mode: "ripresa" });
    const won = recordOf({ ...s, phase: "safe", endCause: "disinnesco", secondsLeft: 83 }, Date.now(), "safe")!;
    const text = shareText(won, "https://x.y/");
    expect(text).toContain("Disinnescato con 01:23");
    expect(text).toContain("seme=SFIDA7&parte=caratterista");
    expect(text).not.toContain(s.bomb!.code);
    const link = recordOf({ ...s, chain: { id: "SFIDA", index: 2, carry: 30 }, phase: "boom", endCause: "tempo" }, Date.now(), "boom")!;
    expect(shareText(link, "https://x.y/")).not.toContain("seme=");
  });
});

test("le preferenze guaste tornano a valori usabili", () => {
  expect(cleanSettings(null)).toEqual(DEFAULTS);
  expect(cleanSettings({ master: 7, sfx: "alto", score: Number.NaN, quality: "ultra", shake: 0 })).toEqual({ ...DEFAULTS, master: 1 });
  expect(cleanSettings({ quality: "bassa", shake: false })).toMatchObject({ quality: "bassa", shake: false });
});
