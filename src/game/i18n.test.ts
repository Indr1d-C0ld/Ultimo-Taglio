import ts from "typescript";
import { afterEach, describe, expect, test } from "vitest";
import { ACTS, FILM, MODIFIERS, stopLine } from "./campaign";
import { ARTICLES, DIFFICULTY_COPY, disclaimer } from "./catalog";
import { cutsNeeded, edgeCarries, netEdges } from "./circuit";
import { EN } from "./en";
import { ARCHETYPES, retitle } from "./generate";
import { GUIDE, guideStep } from "./guide";
import { firstLang, setLang, t, type Lang } from "./i18n";
import { KIT, fitLine } from "./kit";
import { RADIO_ASKS, initialState, radioAnswer, reduce, stages } from "./logic";
import { shareText } from "./share";
import { AWARDS, CAUSE_LABEL, GRADES, recordOf, scoreSheet } from "./stats";
import type { Action, Difficulty, RunState } from "./types";

afterEach(() => setLang("it"));

const SOURCES = Object.entries(import.meta.glob("./**/*.{ts,tsx}", { query: "?raw", import: "default", eager: true }) as Record<string, string>).filter(
  ([file]) => !/\.test\.ts$|\/en\.ts$|\/i18n\.ts$/.test(file),
);

/** Words Italian cannot do without and English does not have. */
const ITALIAN = /(^|[^\p{L}\p{N}])(il|lo|gli|della?|dell|dei|delle|nella?|sul|sulla|che|non|una|uno|con|è|più|già|cosa|questo|questa|filo|fili|scena|tempo|taglio|innesco|tronchese|ripresa)(?=$|[^\p{L}\p{N}])|[àèìòù]/iu;

/** The title of the game is the same in both. */
const italian = (s: string) => ITALIAN.test(s.replace(/ultimo taglio/gi, ""));

function parse(file: string, text: string) {
  return ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
}

/** Every sentence handed to t() or sitting in a localized() table, and every literal that is in neither. */
function harvest() {
  const used = new Set<string>();
  const loose: string[] = [];
  for (const [file, text] of SOURCES) {
    const table = (node: ts.Node, keys: string[] | null, within: boolean) => {
      if (ts.isPropertyAssignment(node)) {
        const key = ts.isStringLiteral(node.name) ? node.name.text : node.name.getText();
        const named = !!keys && keys.includes(key);
        if (ts.isStringLiteralLike(node.initializer)) {
          if (within || !keys || named) used.add(node.initializer.text);
        } else table(node.initializer, keys, named);
      } else if (ts.isStringLiteralLike(node) && ts.isArrayLiteralExpression(node.parent)) {
        if (within || !keys) used.add(node.text);
      } else ts.forEachChild(node, (c) => table(c, keys, within));
    };
    const visit = (node: ts.Node): void => {
      if (ts.isImportDeclaration(node)) return;
      if (ts.isCallExpression(node)) {
        const callee = node.expression.getText();
        const [first, second] = node.arguments;
        if (callee === "t" && first && ts.isStringLiteralLike(first)) {
          used.add(first.text);
          node.arguments.slice(1).forEach(visit);
          return;
        }
        if (callee === "localized" && first) {
          table(first, second && ts.isArrayLiteralExpression(second) ? second.elements.map((e) => (e as ts.StringLiteral).text) : null, false);
          return;
        }
      }
      const raw = ts.isStringLiteralLike(node) || ts.isJsxText(node) ? node.text : ts.isTemplateExpression(node) ? [node.head.text, ...node.templateSpans.map((s) => s.literal.text)].join(" ") : "";
      if (raw.trim().includes(" ") && !raw.includes("ultimo-taglio-v2") && italian(raw)) loose.push(`${file}: ${raw.trim().slice(0, 80)}`);
      ts.forEachChild(node, visit);
    };
    visit(parse(file, text));
  }
  return { used, loose };
}

describe("dizionario", () => {
  const { used, loose } = harvest();

  test("ogni frase del gioco ha la sua versione inglese, e nessuna è di troppo", () => {
    expect(used.size).toBeGreaterThan(900);
    expect([...used].filter((s) => !Object.hasOwn(EN, s))).toEqual([]);
    expect(Object.keys(EN).filter((s) => !used.has(s))).toEqual([]);
  });

  test("nel codice non resta italiano fuori dal dizionario", () => {
    expect(loose.join("\n")).toBe("");
  });

  test("segnaposti, spazi ai bordi e lingua giusta", () => {
    const slots = (s: string) => (s.match(/\{\d\}/g) ?? []).sort().join();
    for (const [it, en] of Object.entries(EN)) {
      expect(slots(en), it).toBe(slots(it));
      expect(/^\s/.test(en), it).toBe(/^\s/.test(it));
      expect(/\s$/.test(en), it).toBe(/\s$/.test(it));
      expect(italian(en), en).toBe(false);
    }
  });
});

test("la lingua: prima l'indirizzo, poi l'ultima scelta, poi il browser", () => {
  expect(firstLang("?lang=en", "it", "it-IT")).toBe("en");
  expect(firstLang("?seme=A", "it", "en-US")).toBe("it");
  expect(firstLang("", null, "it-CH")).toBe("it");
  expect(firstLang("?lang=fr", "boh", "de-DE")).toBe("en");
});

const SEEDS = Array.from({ length: 24 }, (_, i) => `L${i.toString(36).toUpperCase()}${i * 11}`);
const DIFFS: Difficulty[] = ["comparsa", "caratterista", "protagonista"];

/** Shoots a scene doing a bit of everything, and returns every state along the way. */
function shoot(seed: string, difficulty: Difficulty, ending: "safe" | "boom"): RunState[] {
  const takes: RunState[] = [reduce(initialState(), { type: "start", seed, difficulty, mode: "ripresa" })];
  const go = (...actions: Action[]) => actions.forEach((a) => takes.push(reduce(takes.at(-1)!, a)));
  const now = () => takes.at(-1)!;
  const b = now().bomb!;
  go({ type: "hint" }, { type: "tool", tool: "tronchese" }, { type: "pointer-latch" }, { type: "toggle", key: "uv" }, { type: "toggle", key: "xray" }, { type: "toggle", key: "exploded" });
  for (const { id } of RADIO_ASKS) go({ type: "radio", ask: id });
  go({ type: "radio", ask: "uv" }, { type: "tool", tool: "ponticello" }, { type: "pointer-terminal", id: "sw-a" }, { type: "pointer-terminal", id: "sw-b" }, { type: "tool", tool: "cacciavite" }, { type: "pointer-latch" }, { type: "hint" });
  go({ type: "tool", tool: "multimetro" }, { type: "pointer-terminal", id: "det-in" }, { type: "pointer-terminal", id: "det-inhibit" });
  for (const w of b.wires) go({ type: "pointer-terminal", id: w.a }, { type: "pointer-terminal", id: w.b });
  for (const tool of ["nastro", "pinzette", "stetoscopio", "brugola", "pila"] as const) go({ type: "tool", tool }, { type: "pointer-wire", id: b.wires[0]!.id }, ...b.modules.map((m): Action => ({ type: "pointer-part", id: m.id })), { type: "pointer-tilt" });
  if (b.gates.cap) go({ type: "tool", tool: "ponticello" }, { type: "pointer-terminal", id: "cap-hot" }, { type: "pointer-terminal", id: "cap-load" });
  go({ type: "keypad", key: "1" }, { type: "keypad", key: "OK" }, { type: "keypad", key: "C" }, { type: "hint" });
  for (const key of [...b.code, "OK"]) go({ type: "keypad", key });
  go({ type: "hint" }, { type: "tool", tool: "tronchese" });
  if (ending === "boom") go({ type: "pointer-wire", id: b.wires.find((w) => w.role === "trappola")!.id });
  for (const w of b.wires.filter((x) => x.role === "esca" || x.role === "quarzo")) go({ type: "pointer-wire", id: w.id });
  for (const w of b.wires.filter((x) => x.role === "sicura")) {
    const s = now();
    if (s.phase !== "play" || s.twinLeft !== null) break;
    if (edgeCarries(netEdges(b, s), "det-inhibit", "bat-neg", w.id)) go({ type: "pointer-wire", id: w.id });
  }
  go({ type: "tick", dt: 0.5 });
  const twin = b.wires.find((w) => w.role === "gemello");
  if (twin) go({ type: "pointer-wire", id: twin.id });
  return takes;
}

/** Everything about a scene that is not words. */
const bare = (s: RunState) => JSON.stringify(s, (key, value: unknown) => (["log", "notes", "endReason", "title", "cover", "plateLines", "label", "name"].includes(key) ? undefined : value));

describe("in inglese si gioca lo stesso gioco", () => {
  test("stesse mosse, stesso esito; e neanche una parola in italiano", () => {
    for (const seed of SEEDS) {
      for (const difficulty of DIFFS) {
        for (const ending of ["safe", "boom"] as const) {
          const run = (l: Lang) => {
            setLang(l);
            return shoot(seed, difficulty, ending);
          };
          const it = run("it");
          const en = run("en");
          expect(bare(en.at(-1)!)).toBe(bare(it.at(-1)!));
          const last = en.at(-1)!;
          expect(last.phase).toBe(ending);
          const b = last.bomb!;
          const words = [
            ...en.map((s) => s.log.at(-1)!.text),
            ...last.notes,
            last.endReason,
            b.title,
            b.cover,
            ...b.plateLines,
            ...b.modules.flatMap((m) => [m.name, fitLine(b, m.id), ...m.terminals.map((x) => x.label)]),
            ...stages(last).map((x) => x.label),
            ...RADIO_ASKS.flatMap((q) => [q.label, radioAnswer(b, q.id)]),
            shareText(recordOf(last, 0, ending)!, "https://x.y/"),
            ...scoreSheet(recordOf(last, 0, ending)!).map((x) => x.label),
          ];
          for (const w of new Set(words)) expect(italian(w.replace(/https?:\S+/g, "")), w).toBe(false);
        }
      }
    }
  }, 20_000);

  test("tabelle, film, archivio e guida cambiano lingua da soli", () => {
    const all = () => [
      disclaimer(),
      ...ARTICLES.flatMap((a) => [a.title, a.kicker, ...a.body]),
      ...Object.values(DIFFICULTY_COPY).flatMap((d) => [d.label, d.text]),
      ...Object.values(MODIFIERS).flatMap((m) => [m.label, m.text]),
      ...Object.values(ACTS).flatMap((a) => [a.title, a.line]),
      ...FILM.flatMap((f) => [f.title, f.slug, f.brief, f.wrap]),
      ...KIT.flatMap((k) => [k.label, k.fits, k.blurb]),
      ...AWARDS.flatMap((a) => [a.title, a.text]),
      ...Object.values(GRADES).flatMap((g) => [g.label, g.line]),
      ...Object.values(CAUSE_LABEL),
      ...Object.values(ARCHETYPES).flatMap((a) => [a.name, a.cover, a.blurb]),
      ...(["tempo", "trappola", "altro"] as const).map(stopLine),
    ];
    const it = all();
    setLang("en");
    const en = all();
    expect(en.length).toBe(it.length);
    for (const line of en) expect(italian(line), line).toBe(false);
    const s = reduce(initialState(), { type: "start", seed: GUIDE.seed, difficulty: GUIDE.difficulty, mode: "prova" });
    expect(guideStep(s, ["", "", "", ""])!.title).toBe("Make the cover safe");
    setLang("it");
    expect(all()).toEqual(it);
  });

  test("cambiare lingua a scena aperta riscrive targhe e nomi, non l'ordigno", () => {
    const b = reduce(initialState(), { type: "start", seed: "CAMBIO", difficulty: "protagonista", mode: "ripresa" }).bomb!;
    setLang("en");
    const e = retitle(b);
    expect(e.wires).toBe(b.wires);
    expect(e.code).toBe(b.code);
    expect(cutsNeeded(e)).toBe(cutsNeeded(b));
    expect(e.title).not.toBe(b.title);
    expect(e.plateLines.at(-1)).toBe("IV = WIRES − TRAPS");
    setLang("it");
    expect(retitle(e)).toEqual(b);
  });

  test("i segnaposti si riempiono anche se la traduzione li sposta", () => {
    setLang("en");
    expect(t("FILI · {0} letti su {1}", 3, 14)).toBe("WIRES · 3 of 14 read");
  });
});
