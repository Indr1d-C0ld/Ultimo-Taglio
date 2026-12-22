import { localized, t } from "./i18n";
import { cutsNeeded, lineClosed, probeReading, wireSeat, type NetView } from "./circuit";
import { bruiseHealed, bridgeRest, bridgeSentence, firingPath, stepBridge, BRIDGE_BRUISE, type Bruise } from "./detonator";
import { generateBomb, UV_SPOTS } from "./generate";
import { fitLine } from "./kit";
import { BLUNT_CUT_COST, tuningFor } from "./tuning";
import { colorName, terminalLabel } from "./palette";
import { chainClock, type Chain } from "./sequence";
import type { Action, Bomb, RadioAsk, Difficulty, EndCause, LogLine, Mode, Modifier, RunState, Wire } from "./types";

const TILT_LIMIT = 0.32;
/** How far the hand can tip the prop: enough to show its underside to a low camera. */
export const TILT_REACH = 1.1;
const MAX_TICK = 0.5;

export function initialState(): RunState {
  return {
    phase: "boot",
    mode: "ripresa",
    difficulty: "caratterista",
    seed: "",
    bomb: null,
    secondsLeft: 0,
    timeAcc: 0,
    lidOpen: false,
    pressureShunted: false,
    tiltLocked: false,
    capDumped: false,
    codeUnlocked: false,
    dialMatched: false,
    dialDigits: [0, 0, 0],
    keypad: "",
    displayDead: false,
    ledsBlind: false,
    uv: false,
    xray: false,
    exploded: false,
    tool: "occhio",
    selectedId: null,
    probeA: null,
    pendingJumper: null,
    jumpers: [],
    cutIds: [],
    knownWireIds: [],
    notes: [],
    log: [],
    logSeq: 1,
    hintsUsed: 0,
    asked: [],
    mistakes: 0,
    attitude: { x: 0, z: 0 },
    listenLeft: 0,
    listenKind: null,
    decoded: { uv: false, blinks: false, morse: false },
    dialPenalty: false,
    pingCount: 0,
    forceNicks: 0,
    endReason: "",
    markedIds: [],
    cellSpare: true,
    warned30: false,
    bridge: 0,
    bridgeHot: false,
    bridgeCause: null,
    bridgeWarned: false,
    rush: false,
    twinLeft: null,
    mods: [],
    campaign: null,
    chain: null,
    endCause: null,
    tally: { elapsed: 0, probes: 0, wrongCodes: 0, decoyCuts: 0, lineCuts: 0, stageAt: {} },
  };
}

function say(s: RunState, text: string, tone: LogLine["tone"]): RunState {
  const line: LogLine = { id: s.logSeq, text, tone };
  return { ...s, logSeq: s.logSeq + 1, log: [...s.log, line].slice(-32) };
}

function note(s: RunState, text: string): RunState {
  if (s.notes.includes(text)) return s;
  return { ...s, notes: [...s.notes, text] };
}

function boom(s: RunState, cause: EndCause, reason: string): RunState {
  return { ...say(s, reason, "bad"), phase: "boom", endReason: reason, endCause: cause, listenLeft: 0 };
}

function bump(s: RunState, key: "probes" | "wrongCodes" | "decoyCuts" | "lineCuts"): RunState {
  return { ...s, tally: { ...s.tally, [key]: s.tally[key] + 1 } };
}

/** Stamps the moment a stage first reads as done. */
function stamp(s: RunState): RunState {
  if (!s.bomb || (s.phase !== "play" && s.phase !== "safe")) return s;
  let stageAt = s.tally.stageAt;
  for (const stage of stages(s)) {
    if (stage.done && stageAt[stage.id] === undefined) {
      stageAt = { ...stageAt, [stage.id]: Math.round(s.tally.elapsed * 10) / 10 };
    }
  }
  return stageAt === s.tally.stageAt ? s : { ...s, tally: { ...s.tally, stageAt } };
}

function ownerOf(bomb: Bomb, terminalId: string): string {
  if (terminalId.startsWith("sw-")) return "chassis";
  for (const m of bomb.modules) {
    if (m.terminals.some((t) => t.id === terminalId)) return m.id;
  }
  return "chassis";
}

function interior(terminalId: string): boolean {
  return !terminalId.startsWith("sw-");
}

function viewOf(s: RunState): NetView {
  return {
    cutIds: s.cutIds,
    jumpers: s.jumpers,
    codeUnlocked: s.codeUnlocked,
    capDumped: s.capDumped,
  };
}

function describePair(s: RunState, a: string, b: string): { text: string; wireId?: string } {
  const bomb = s.bomb!;
  const pair = new Set([a, b]);
  if (pair.has("cap-hot") && pair.has("cap-load")) {
    return {
      text: s.capDumped
        ? t("Condensatore di scena inerte. Il carico fittizio ha già assorbito la scarica di copione.")
        : t("Condensatore carico. Il morsetto CARICO FITTIZIO è l'unico ponticello sicuro: non passa dal percorso dell'innesco."),
    };
  }
  if (pair.has("cap-hot") && pair.has("bat-pos")) {
    return {
      text: s.capDumped
        ? t("Scaricato. COND + non è più vincolato alla cella.")
        : t("Vincolo interno: COND + e BAT + sono lo stesso nodo finché non scarichi sul carico fittizio. Tagliare l'alimentazione adesso lascia la scarica sull'innesco."),
    };
  }
  if (pair.has("sw-a") && pair.has("sw-b")) {
    return {
      text: s.pressureShunted
        ? t("Microswitch di copertura già tenuto aperto dal ponticello.")
        : t("Microswitch del coperchio. Va ponticellato prima del cacciavite. Non è sul percorso dell'innesco."),
    };
  }
  const reading = probeReading(bomb, viewOf(s), a, b);
  const bridge =
    pair.has("det-in") || pair.has("det-inhibit")
      ? ` ${bridgeSentence(s.bridge, s.bridgeHot, !!(s.bomb?.gates.cap && !s.capDumped))}`
      : "";
  if (pair.has("cap-hot") && pair.has("det-in")) {
    return { text: t("Un ponticello diretto fra COND + e INNESCO chiude il copione. {0}{1}", reading.text, bridge) };
  }
  if (pair.has("bat-pos") && pair.has("det-in") && !reading.wireId) {
    return { text: t("{0} Un ponticello diretto, invece, sarebbe l'innesco stesso.{1}", reading.text, bridge) };
  }
  if (pair.has("det-in") && pair.has("det-inhibit")) {
    return { text: t("I due morsetti del tubo non si parlano. L'inibitore non è il ritorno dell'innesco.{0}", bridge) };
  }
  return bridge ? { ...reading, text: `${reading.text}${bridge}` } : reading;
}

/** What still holds the line, if anything: `hold` for the rules, `reason` for the sentence. */
function guards(s: RunState): { ok: boolean; hold: Bruise; reason: string } {
  const bomb = s.bomb!;
  if (!s.lidOpen) return { ok: false, hold: "other", reason: t("{0} ancora {1}", bomb.cover, shut(bomb)) };
  if (bomb.gates.cap && !s.capDumped) return { ok: false, hold: "cap", reason: t("condensatore di scena ancora carico") };
  if (bomb.gates.keypad && !s.codeUnlocked) return { ok: false, hold: "code", reason: t("sportello del codice ancora chiuso") };
  return { ok: true, hold: "other", reason: "" };
}

function requirePlay(s: RunState): RunState | null {
  if (!s.bomb || (s.phase !== "play" && s.phase !== "boot")) return s;
  return null;
}

function live(s: RunState): boolean {
  return s.phase === "play" && !!s.bomb;
}

export function reduce(state: RunState, action: Action): RunState {
  return stamp(oneTake(step(state, action)));
}

/** «Senza rete»: the director wants it right the first time, so the first slip ends the scene. */
function oneTake(s: RunState): RunState {
  if (s.phase !== "play" || !s.mods.includes("senza-rete") || s.mistakes === 0) return s;
  return boom(s, "regista", t("Un errore, e il regista voleva buona la prima. Stop."));
}

function step(state: RunState, action: Action): RunState {
  switch (action.type) {
    case "abort":
      return { ...initialState(), difficulty: state.difficulty, mode: state.mode, seed: state.seed };
    case "start":
      return start(action.seed, action.difficulty, action.mode, action.mods ?? [], action.campaign ?? null, action.chain ?? null);
    case "archive-denied":
      return state.phase === "play" ? say(state, t("Il copione è strappato: l'archivio resta chiuso fino a fine scena."), "warn") : state;
    case "tool":
      return { ...state, tool: action.tool, probeA: null, pendingJumper: null };
    case "select":
      return { ...state, selectedId: action.id };
    case "toggle":
      return toggle(state, action.key);
    case "tick":
      return tick(state, action.dt);
    case "pointer-part":
      return onPart(state, action.id);
    case "pointer-terminal":
      return onTerminal(state, action.id);
    case "pointer-wire":
      return onWire(state, action.id);
    case "pointer-latch":
      return onLatch(state);
    case "pointer-tilt":
      return onTilt(state);
    case "keypad":
      return onKeypad(state, action.key);
    case "dial":
      return onDial(state, action.index, action.dir);
    case "rotate":
      return onRotate(state, action.dx, action.dz);
    case "reset-attitude":
      return { ...state, attitude: { x: 0, z: 0 } };
    case "listen":
      return onListen(state);
    case "hint":
      return onHint(state);
    case "radio":
      return onRadio(state, action.ask);
    default:
      return state;
  }
}

function start(seed: string, difficulty: Difficulty, mode: Mode, mods: Modifier[], campaign: string | null, chain: Chain | null): RunState {
  const clean = seed.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12) || "CIAK01";
  const made = generateBomb(clean, difficulty);
  const base = tuningFor(difficulty, mods).seconds;
  const bomb = { ...made, seconds: chain ? Math.round(base * chainClock(chain.index)) + chain.carry : base };
  let s = say(initialState(), t("{0}. Seme {1}. Il tempo {2}", bomb.title, clean, mode === "prova" ? t("è in prova generale.") : t("è in ripresa.")), "info");
  if (chain) {
    s = say(
      s,
      chain.index === 0
        ? t("Piano sequenza: nessuno stacco. Un terzo del tempo che avanzi te lo porti nella scena dopo.")
        : t("Piano sequenza, scena {0}. {1}", chain.index + 1, chain.carry ? t("Ti porti dietro {0} secondi.", chain.carry) : t("Dalla scena prima non ti porti niente.")),
      "info",
    );
  }
  s = say(s, t("I colori non hanno un significato fisso. Il multimetro legge il percorso: cella, giunti, perle, relè. Non il costume del filo."), "info");
  const broken = mods.includes("display-rotto");
  return {
    ...s,
    phase: "play",
    mode,
    difficulty,
    seed: clean,
    bomb,
    secondsLeft: bomb.seconds,
    mods,
    campaign,
    chain,
    // A dead display with no service cell: the count runs where nobody can read it.
    displayDead: broken,
    cellSpare: !broken,
  };
}

function toggle(s: RunState, key: "uv" | "xray" | "exploded"): RunState {
  const next = !s[key];
  let n: RunState = { ...s, [key]: next };
  if (key === "uv" && next) {
    n = say(n, t("Lampada UV accesa. Da qualche parte sul guscio c'è una cifra che si vede solo così: giragli intorno."), "info");
  } else if (key === "uv") {
    n = say(n, t("Lampada UV spenta."), "info");
  } else if (key === "xray") {
    n = say(n, next ? t("Raggi di scena: il guscio diventa velo.") : t("Raggi spenti."), "info");
  } else if (key === "exploded") {
    n = say(n, next ? t("Vista esplosa. I moduli si scostano, l'assetto non cambia.") : t("Moduli richiusi."), "info");
  }
  return n;
}

function advanceBridge(s: RunState, dt: number): RunState {
  if (s.phase !== "play" || !s.bomb) return s;
  const bomb = s.bomb;
  let hot = s.bridgeHot;
  let cause = s.bridgeCause;
  const wasHot = hot;
  if (hot && bruiseHealed(s)) {
    hot = false;
    cause = null;
  }
  const capLive = !!(bomb.gates.cap && !s.capDumped);
  const rest = bridgeRest(firingPath(bomb, viewOf(s)), capLive);
  const stepped = stepBridge(s.bridge, hot, rest, dt, s.mode === "prova");
  if (stepped.saturated) {
    return boom(
      { ...s, bridge: 1, bridgeHot: true }, "ponte",
      t("Il ponte di scena ha saturato. Il tubo chiude il copione da solo."),
    );
  }
  let n: RunState = { ...s, bridge: stepped.bridge, bridgeHot: hot, bridgeCause: cause };
  if (hot && !n.bridgeWarned && stepped.bridge >= 0.75) {
    n = say(n, t("Ponte oltre il settantacinque. Solo la guardia che l'ha ferito lo raffredda."), "warn");
    n = { ...n, bridgeWarned: true };
  }
  if (wasHot && !hot) {
    n = say(n, t("La guardia è a posto. Il ponte smette di salire e torna al minimo di copione."), "good");
  }
  return n;
}

function tick(s: RunState, dt: number): RunState {
  if (s.phase !== "play" || !s.bomb) return s;
  // The scene clock batches frames into ticks of about a quarter second, so the
  // clamp must sit above that or the countdown runs slow. It only guards
  // against a stalled tab handing over one huge delta.
  const step = Math.min(Math.max(dt, 0), MAX_TICK);
  let n: RunState = { ...s, tally: { ...s.tally, elapsed: s.tally.elapsed + step } };
  s = n;
  if (s.listenLeft > 0) {
    const left = s.listenLeft - step;
    if (left <= 0) n = finishListen(s);
    else n = { ...s, listenLeft: left };
  }
  n = advanceBridge(n, step);
  if (n.phase !== "play") return n;
  if (n.mode !== "ripresa" || !n.bomb) return n;
  const bomb = n.bomb;

  // The line is open and the display has stopped: only the twin counts now, at its own pace.
  if (n.twinLeft !== null) {
    let acc = n.timeAcc + step;
    let twin = n.twinLeft;
    while (acc >= 1) {
      acc -= 1;
      twin -= 1;
    }
    if (twin <= 0) {
      return boom(
        { ...n, twinLeft: 0, timeAcc: 0 }, "gemello",
        t("Il secondo conteggio è arrivato a zero. L'innesco aveva un gemello sul morsetto TEST, e nessuno gli ha tagliato il filo."),
      );
    }
    return { ...n, twinLeft: twin, timeAcc: acc };
  }

  let acc = n.timeAcc + step * (n.rush ? 2 : 1);
  let left = n.secondsLeft;
  let whole = 0;
  while (acc >= 1) {
    acc -= 1;
    whole += 1;
  }
  if (whole === 0) return { ...n, timeAcc: acc };

  left -= whole;
  if (left <= 0) return boom({ ...n, secondsLeft: 0, timeAcc: 0 }, "tempo", t("Il tempo di scena è finito. Sipario."));

  n = { ...n, secondsLeft: left, timeAcc: acc };

  if (n.mode === "ripresa" && !n.warned30 && left <= 30) {
    n = say({ ...n, warned30: true }, t("Trenta secondi. Le mani pesano, il copione no."), "warn");
  }

  const senso = bomb.wires.find((w) => w.role === "senso");
  const sensoCut = !!senso && n.cutIds.includes(senso.id);
  const pinging = bomb.gates.receiver && !n.codeUnlocked && !sensoCut;
  if (pinging) {
    const { pingEvery, pingCost } = tuningFor(bomb.difficulty, n.mods);
    const due = Math.floor((bomb.seconds - left) / pingEvery);
    if (due > n.pingCount) {
      const hits = due - n.pingCount;
      left -= hits * pingCost;
      n = say(
        { ...n, pingCount: due, secondsLeft: Math.max(0, left), bridge: n.bridgeHot ? n.bridge + hits * 0.12 : Math.min(0.48, n.bridge + hits * 0.08) },
        n.bridgeHot
          ? t("Ping radio di scena: l'antenna ruba secondi e spinge il ponte già in salita.")
          : t("Ping radio di scena: l'antenna ruba secondi finché il codice non la zittisce."),
        "warn",
      );
      if (n.bridge >= 1) return boom(n, "antenna", t("Il ping ha spinto il ponte di scena fino a saturazione."));
      if (left <= 0) return boom(n, "antenna", t("Il ping di copione ha mangiato l'ultimo secondo."));
    }
  }

  if (bomb.gates.dial && !n.dialMatched && !n.dialPenalty && bomb.seconds - n.secondsLeft > bomb.seconds * 0.5) {
    const penalized = n.secondsLeft - 25;
    n = say(
      { ...n, dialPenalty: true, secondsLeft: Math.max(0, penalized) },
      t("Il contatore B, ignorato, salta in avanti di venticinque secondi."),
      "warn",
    );
    if (penalized <= 0) return boom(n, "contatore", t("Il contatore secondario ha chiuso la scena."));
  }

  return n;
}

function onTerminal(s: RunState, id: string): RunState {
  if (!live(s) || !s.bomb) {
    if (!s.bomb) return s;
    return { ...s, selectedId: ownerOf(s.bomb, id) };
  }
  const bomb = s.bomb;
  let n: RunState = { ...s, selectedId: ownerOf(bomb, id) };
  if (interior(id) && !n.lidOpen) {
    return say(n, t("{0} copre i morsetti interni. Prima la chiusura, poi le mani.", cap(theCover(bomb))), "warn");
  }
  if (n.tool === "multimetro") return probe(n, id);
  if (n.tool === "ponticello") return jumper(n, id);
  if (n.tool === "pinzette") return pullJumper(n, id);
  if (n.tool === "pila") return useCell(n);
  return n;
}

function pullJumper(s: RunState, id: string): RunState {
  const hit = s.jumpers.find((j) => j.a === id || j.b === id);
  if (!hit) return say(s, t("Nessun coccodrillo su questo morsetto."), "info");
  const jumpers = s.jumpers.filter((j) => j !== hit);
  if (hit.kind === "pressure") {
    if (s.lidOpen) {
      return boom(
        { ...s, jumpers }, "microswitch",
        t("Ponticello tolto a copertura aperta. Il microswitch chiude il contatto."),
      );
    }
    return say(
      { ...s, jumpers, pressureShunted: false },
      t("Coccodrilli via dal microswitch. La chiusura è di nuovo armata."),
      "warn",
    );
  }
  if (hit.kind === "cap") {
    return say({ ...s, jumpers }, t("Ponticello tolto. La scarica non rientra nel cilindro."), "info");
  }
  return say({ ...s, jumpers }, t("Ponticello rimosso."), "info");
}

function useCell(s: RunState): RunState {
  if (!s.cellSpare) return say(s, t("La pila di servizio è già sul banco. Non ce n'è un'altra."), "warn");
  if (!s.displayDead) return say(s, t("Il display è acceso. Tieni la pila per quando il vetro muore."), "info");
  return say(
    { ...s, displayDead: false, cellSpare: false },
    t("Pila di servizio sul timer. Il vetro torna. Il filo dell'alimentazione resta tagliato."),
    "good",
  );
}

function onPart(s: RunState, id: string): RunState {
  const n: RunState = { ...s, selectedId: id };
  if (!live(s) || !s.bomb) return n;
  if (n.tool === "pila" && (id === "battery" || id === "timer")) return useCell(n);
  if (n.tool === "brugola" && id === "tilt") return onTilt(n);
  if (n.tool === "stetoscopio" && (id === "leds" || id === "receiver")) return onListen(n);
  if (id === "leds") return n.tool === "occhio" || n.tool === "maneggio" ? n : say(n, t("Cluster: nessun attrezzo. I lampi si contano a occhio."), "info");
  if (n.tool === "cacciavite" && id === "tilt") {
    return say(n, t("La vite del grano è una brugola. Il cacciavite delle chiusure non entra."), "warn");
  }
  if (n.tool === "occhio" || n.tool === "maneggio") return n;
  return say(n, fitLine(n.bomb, id), "info");
}

function probe(s: RunState, id: string): RunState {
  if (!s.probeA) return say({ ...s, probeA: id }, t("Sonda A su {0}.", terminalLabel(id)), "info");
  if (s.probeA === id) return say({ ...s, probeA: null }, t("Sonda ritirata."), "info");
  const reading = describePair(s, s.probeA, id);
  let n: RunState = bump({ ...s, probeA: null }, "probes");
  n = say(n, `${terminalLabel(s.probeA)} ↔ ${terminalLabel(id)} — ${reading.text}`, reading.wireId ? "good" : "info");
  n = note(n, `${terminalLabel(s.probeA)} ↔ ${terminalLabel(id)}: ${reading.text}`);
  if (reading.wireId && !n.knownWireIds.includes(reading.wireId)) {
    n = { ...n, knownWireIds: [...n.knownWireIds, reading.wireId] };
  }
  return n;
}

function jumper(s: RunState, id: string): RunState {
  if (!s.pendingJumper) return say({ ...s, pendingJumper: id }, t("Primo capo su {0}.", terminalLabel(id)), "info");
  const a = s.pendingJumper;
  const b = id;
  if (a === b) return say({ ...s, pendingJumper: null }, t("Ponticello annullato."), "info");
  const pair = new Set([a, b]);
  let n: RunState = { ...s, pendingJumper: null };

  if (pair.has("sw-a") && pair.has("sw-b")) {
    if (n.pressureShunted) return say(n, t("Il microswitch è già in sicura."), "info");
    n = { ...n, pressureShunted: true, jumpers: [...n.jumpers, { a, b, kind: "pressure" }] };
    return say(n, t("Ponticello sul microswitch. Il cacciavite adesso può aprire."), "good");
  }
  if (pair.has("cap-hot") && pair.has("cap-load")) {
    if (!n.bomb?.gates.cap) return say(n, t("Qui non c'è un condensatore di scena."), "warn");
    if (n.capDumped) return say(n, t("Scarica già avvenuta."), "info");
    n = { ...n, capDumped: true, jumpers: [...n.jumpers, { a, b, kind: "cap" }] };
    return say(n, t("Il condensatore di scena scarica sul carico fittizio. Un clic da studio, niente altro."), "good");
  }
  if ((pair.has("cap-hot") && pair.has("det-in")) || (pair.has("bat-pos") && pair.has("det-in"))) {
    return boom(n, "ponticello", t("Il ponticello ha chiuso l'innesco di scena. Taglio sbagliato di montaggio."));
  }
  return say({ ...n, mistakes: n.mistakes + 1 }, t("Ponticello senza effetto. Quei due morsetti non formano una guardia."), "warn");
}

function onWire(s: RunState, id: string): RunState {
  if (!s.bomb) return s;
  const bomb = s.bomb;
  const wire = bomb.wires.find((w) => w.id === id);
  if (!wire) return s;
  let n: RunState = { ...s, selectedId: id };
  if (!live(s)) return n;
  if (n.tool === "nastro") {
    if (!n.lidOpen) return say(n, t("Non raggiungi i fili con {0} {1}.", theCover(bomb), shut(bomb)), "warn");
    const on = n.markedIds.includes(id);
    const markedIds = on ? n.markedIds.filter((item) => item !== id) : [...n.markedIds, id];
    return say(
      { ...n, markedIds },
      on ? t("Nastro tolto dal {0}.", colorName(wire.color).toLowerCase()) : t("Nastro giallo sul {0}. Il circuito non cambia.", colorName(wire.color).toLowerCase()),
      "info",
    );
  }
  if (n.tool === "pinzette") return say(n, t("Le pinzette staccano i coccodrilli, non i fili."), "info");
  if (n.tool !== "tronchese") {
    if (n.tool === "occhio") return n;
    const ends = n.knownWireIds.includes(id)
      ? t("da {0} a {1}", terminalLabel(wire.a), terminalLabel(wire.b))
      : t("capi non ancora misurati");
    return say(n, t("{0}, {1}. Impugna la tronchese per tagliare.", colorName(wire.color), ends), "info");
  }
  if (!n.lidOpen) return say(n, t("Non raggiungi i fili con {0} {1}.", theCover(bomb), shut(bomb)), "warn");
  if (n.cutIds.includes(id)) return say(n, t("Questo tratto è già tagliato."), "info");

  if (wire.role === "trappola") {
    return boom(n, "trappola", t("Il {0} stava sul percorso dalla cella all'innesco. Il colore non c'entra, il verso sì.", colorName(wire.color).toLowerCase()));
  }
  if (wire.role === "esca") {
    n = bump({ ...n, cutIds: [...n.cutIds, id], knownWireIds: know(n, id) }, "decoyCuts");
    if (n.mods.includes("tronchese-spuntata") && n.mode === "ripresa") {
      n = { ...n, secondsLeft: Math.max(0, n.secondsLeft - BLUNT_CUT_COST) };
      if (n.secondsLeft <= 0) return boom(n, "tempo", t("Un taglio a vuoto con la tronchese spuntata ha bruciato gli ultimi secondi."));
      return say(n, t("{0} tagliato a fatica: la tronchese spuntata si mangia {1} secondi. {2}", colorName(wire.color), BLUNT_CUT_COST, wireSeat(bomb, viewOf(n), id)), "warn");
    }
    return say(n, t("{0} tagliato. {1}", colorName(wire.color), wireSeat(bomb, viewOf(n), id)), "info");
  }
  if (wire.role === "quarzo") {
    n = { ...n, cutIds: [...n.cutIds, id], knownWireIds: know(n, id), rush: true, mistakes: n.mistakes + 1 };
    return say(n, t("Hai tagliato il quarzo. Il timer non si ferma: perde il passo e il conto corre al doppio."), "bad");
  }
  if (wire.role === "gemello") {
    n = { ...n, cutIds: [...n.cutIds, id], knownWireIds: know(n, id) };
    if (n.twinLeft === null) {
      return say(n, t("Filo del TEST tagliato. Sotto l'innesco un secondo conteggio, che nessuno aveva annunciato, resta senza corrente."), "good");
    }
    const twin = n.twinLeft;
    n = { ...n, phase: "safe", endCause: "disinnesco" };
    return {
      ...say(n, t("Il gemello si ferma. Adesso sì: l'innesco di scena resta muto."), "good"),
      endReason: t("Gemello fermato a {0} {1} dallo zero, con {2} fermi sul display.", twin, twin === 1 ? t("secondo") : t("secondi"), formatClock(n.secondsLeft)),
    };
  }
  if (wire.role === "senso") {
    n = {
      ...n,
      cutIds: [...n.cutIds, id],
      ledsBlind: true,
      secondsLeft: n.mode === "ripresa" ? Math.max(0, n.secondsLeft - 12) : n.secondsLeft,
    };
    n = say(n, t("Onda di scena interrotta. Il cluster si spegne: se non avevi contato i lampi, la seconda cifra non si legge più."), "warn");
    if (n.secondsLeft <= 0) return boom(n, "tempo", t("Il taglio sul senso ha bruciato gli ultimi secondi."));
    return n;
  }
  if (wire.role === "alimentazione") {
    if (bomb.gates.cap && !n.capDumped) {
      return boom(n, "condensatore", t("Alimentazione tagliata col condensatore carico: la scarica di scena finisce sull'innesco."));
    }
    n = { ...n, cutIds: [...n.cutIds, id], displayDead: true };
    return say(n, t("Il display LCD si spegne. Il tempo di scena, dietro, continua."), "warn");
  }

  const g = guards(n);
  if (!g.ok) {
    const nick = n.forceNicks + 1;
    const relayHeld = bomb.gates.keypad && !n.codeUnlocked && g.hold === "code";
    if (nick >= 2) {
      return boom(
        { ...n, forceNicks: nick }, "forzatura",
        relayHeld
          ? t("Hai forzato due volte la linea tenuta dal relè del codice. Il copione chiude.")
          : t("Hai forzato la guardia due volte. L'innesco di scena chiude il piano."),
      );
    }
    n = {
      ...n,
      forceNicks: nick,
      mistakes: n.mistakes + 1,
      secondsLeft: n.mode === "ripresa" ? Math.max(1, n.secondsLeft - 8) : n.secondsLeft,
      bridgeHot: true,
      bridgeCause: g.hold,
      bridge: Math.max(n.bridge, BRIDGE_BRUISE),
    };
    return say(
      n,
      relayHeld
        ? t("Il relè del codice è chiuso in parallelo. La tronchese non apre la linea, e il ponte di scena parte: circa nove secondi.")
        : t("La tronchese non morde: {0}. Il ponte parte. Circa nove secondi, poi satura. Un secondo tentativo chiude subito.", g.reason),
      "warn",
    );
  }

  n = bump({ ...n, cutIds: [...n.cutIds, id], knownWireIds: know(n, id) }, "lineCuts");
  if (lineClosed(bomb, viewOf(n))) {
    return say(
      n,
      t("{0} aperto, ma l'INIBITORE vede ancora BAT − da un altro ramo. La linea resta chiusa.", colorName(wire.color)),
      "warn",
    );
  }
  if (n.twinLeft !== null) return say(n, t("La linea è già aperta. Non è lei che sta contando."), "warn");
  const twinWire = bomb.wires.find((w) => w.role === "gemello");
  if (bomb.twin !== null && twinWire && !n.cutIds.includes(twinWire.id)) {
    // Waking the twin is a slip: the scene can still be saved, but not as a clean take.
    n = { ...n, twinLeft: bomb.twin, timeAcc: 0, mistakes: n.mistakes + 1, bridge: 0, bridgeHot: false, bridgeCause: null };
    return say(
      n,
      n.mode === "ripresa"
        ? t("Inibitore aperto. Il display si ferma. Poi, sotto l'innesco, qualcosa ricomincia a contare: {0} secondi. C'è un altro filo.", bomb.twin)
        : t("Inibitore aperto. Il display si ferma. Poi, sotto l'innesco, si accende un secondo conteggio: in prova resta fermo, ma c'è un altro filo da trovare."),
      "bad",
    );
  }
  n = { ...n, phase: "safe", endCause: "disinnesco", bridge: 0, bridgeHot: false, bridgeCause: null };
  const left = n.secondsLeft;
  return {
    ...say(n, t("Inibitore aperto. L'innesco di scena resta muto. Il timer si ferma."), "good"),
    endReason: t("Disinnescato con {0} ancora sul display.", formatClock(left)),
  };
}

function know(s: RunState, id: string): string[] {
  return s.knownWireIds.includes(id) ? s.knownWireIds : [...s.knownWireIds, id];
}

/** Lid and glass are masculine, the canopy is not: every sentence about the cover goes through here. */
const canopy = (b: Bomb) => b.archetype === "cilindro";
const theCover = (b: Bomb) => (canopy(b) ? t("la {0}", b.cover) : t("il {0}", b.cover));
const ajar = (b: Bomb) => (canopy(b) ? t("aperta") : t("aperto"));
const shut = (b: Bomb) => (canopy(b) ? t("chiusa") : t("chiuso"));

function onLatch(s: RunState): RunState {
  if (!live(s) || !s.bomb) return { ...s, selectedId: "latch" };
  const bomb = s.bomb;
  let n: RunState = { ...s, selectedId: "latch" };
  if (n.tool === "brugola") return say(n, t("La brugola è per la vite del grano, non per le chiusure."), "info");
  if (n.tool !== "cacciavite") return say(n, t("Le chiusure vogliono il cacciavite, non le mani nude."), "info");
  if (n.lidOpen) return say(n, t("{0} è già {1}.", cap(theCover(bomb)), ajar(bomb)), "info");
  if (bomb.gates.pressure && !n.pressureShunted) {
    return boom(n, "microswitch", t("Il microswitch sotto {0} ha chiuso il contatto. Andava ponticellato prima.", theCover(bomb)));
  }
  n = { ...n, lidOpen: true };
  return say(n, t("{0} {1}. I moduli di scena sono raggiungibili.", cap(bomb.cover), ajar(bomb)), "good");
}

function onTilt(s: RunState): RunState {
  if (!live(s) || !s.bomb) return { ...s, selectedId: "tilt" };
  const bomb = s.bomb;
  let n: RunState = { ...s, selectedId: "tilt" };
  if (!bomb.gates.tilt) return say(n, t("In questa scena non c'è un grano d'inclinazione."), "info");
  if (!n.lidOpen) return say(n, t("La vite di blocco è sotto la copertura."), "warn");
  if (n.tool === "cacciavite") return say(n, t("La vite del grano è una brugola. Il cacciavite delle chiusure non entra."), "warn");
  if (n.tool !== "brugola") return say(n, t("La vite di blocco vuole la brugola."), "info");
  if (n.tiltLocked) return say(n, t("Assetto già bloccato. Puoi maneggiare l'ordigno."), "info");
  return say({ ...n, tiltLocked: true }, t("Vite di blocco serrata. Il grano non chiude più il contatto."), "good");
}

function onKeypad(s: RunState, key: string): RunState {
  if (!live(s) || !s.bomb?.gates.keypad) return s;
  if (key === "C") return say({ ...s, keypad: "" }, t("Tastierino azzerato."), "info");
  if (key === "OK") {
    if (s.keypad.length !== 4) return say(s, t("Servono quattro cifre."), "warn");
    if (s.keypad === s.bomb.code) {
      let n: RunState = { ...s, codeUnlocked: true, keypad: "" };
      n = say(n, t("Codice accettato. Lo sportello sulla linea di scena si ritrae."), "good");
      if (s.bomb.gates.receiver) n = say(n, t("L'antenna smette di rubare secondi."), "info");
      return n;
    }
    const left = s.mode === "ripresa" ? Math.max(1, s.secondsLeft - 10) : s.secondsLeft;
    return say(
      bump({ ...s, keypad: "", mistakes: s.mistakes + 1, secondsLeft: left }, "wrongCodes"),
      t("Codice rifiutato. Il copione non perdona a orecchio."),
      "warn",
    );
  }
  if (!/^[0-9]$/.test(key)) return s;
  if (s.keypad.length >= 4) return s;
  return { ...s, keypad: s.keypad + key };
}

function onDial(s: RunState, index: 0 | 1 | 2, dir: 1 | -1): RunState {
  if (!live(s) || !s.bomb?.dial) return s;
  if (!s.lidOpen) return say(s, t("Il contatore B è sotto la copertura."), "warn");
  const digits: [number, number, number] = [...s.dialDigits];
  digits[index] = (digits[index] + dir + 10) % 10;
  const matched = digits.every((d, i) => d === s.bomb!.dial![i]);
  let n: RunState = { ...s, dialDigits: digits, dialMatched: matched };
  if (matched && !s.dialMatched) n = say(n, t("Contatore B allineato. Il salto di tempo non arriverà."), "good");
  return n;
}

function onRotate(s: RunState, dx: number, dz: number): RunState {
  if (!s.bomb) return s;
  if (s.tool !== "maneggio") return s;
  if (s.phase !== "play") return s;
  const x = clamp(s.attitude.x + dx, -TILT_REACH, TILT_REACH);
  const z = clamp(s.attitude.z + dz, -TILT_REACH, TILT_REACH);
  const n: RunState = { ...s, attitude: { x, z } };
  if (!s.bomb.gates.tilt || s.tiltLocked) return n;
  const mag = Math.hypot(x, z);
  if (mag > TILT_LIMIT) {
    return boom(n, "grano", t("Il grano di scena ha toccato il contatto. L'ordigno andava bloccato prima del maneggio."));
  }
  return n;
}

/** Seconds the stethoscope stays on the antenna: two full runs of the beat, so a missed count can be checked. */
export function listenSpan(bomb: Bomb): number {
  return 2 * beatCycle(Number(bomb.code[2] ?? 3)) + 0.3;
}

export const BEAT = 0.34;
export function beatCycle(beats: number): number {
  return beats * BEAT + 1.1;
}

function onListen(s: RunState): RunState {
  if (!live(s) || !s.bomb) return s;
  if (s.selectedId === "leds") return say(s, t("Il cluster non si ascolta: i lampi si contano a occhio, da vicino."), "info");
  if (s.tool !== "stetoscopio") return say(s, t("Serve lo stetoscopio di scena. L'orecchio nudo non tiene il tempo del battito."), "warn");
  if (s.listenLeft > 0) return s;
  if (s.selectedId === "receiver") {
    if (!s.bomb.gates.receiver) return say(s, t("Nessuna antenna in questa scena."), "warn");
    return say(
      { ...s, listenLeft: listenSpan(s.bomb), listenKind: "receiver" },
      t("Stetoscopio sull'antenna. Conta i battiti fra una pausa e l'altra: passano due volte."),
      "info",
    );
  }
  return say(s, t("Lo stetoscopio va sul ricevitore."), "info");
}

function finishListen(s: RunState): RunState {
  const n: RunState = { ...s, listenLeft: 0, listenKind: null };
  return s.listenKind === "receiver" ? say(n, t("Stetoscopio via. Se hai perso il conto, riascolta."), "info") : n;
}

function onHint(s: RunState): RunState {
  if (!live(s) || !s.bomb) return s;
  if (s.mods.includes("suggeritore-muto")) return say(s, t("In questa scena il suggeritore non c'è. Te la cavi da solo."), "warn");
  if (s.hintsUsed >= 4) return say(s, t("Il suggeritore ha finito le battute."), "warn");
  const { text, gives } = hintFor(s);
  let n: RunState = { ...s, hintsUsed: s.hintsUsed + 1 };
  if (gives) n = { ...n, decoded: { ...n.decoded, [gives]: true } };
  if (n.mode === "ripresa" && !n.mods.includes("suggeritore-gratis")) {
    n = { ...n, secondsLeft: Math.max(1, n.secondsLeft - 18) };
  }
  n = note(n, t("Suggerimento: {0}", text));
  return say(n, text, "warn");
}

/** Seconds of airtime one question costs in a take. */
export const RADIO_COST = 8;

export const RADIO_ASKS: { id: RadioAsk; label: string }[] = localized([
  { id: "trappole", label: "Quante trappole?" },
  { id: "tagli", label: "Quanti tagli sulla linea?" },
  { id: "gemello", label: "C'è un secondo timer?" },
  { id: "rotti", label: "Fili rotti sotto la guaina?" },
  { id: "uv", label: "Dove punto la UV?" },
], ["label"]);

/** The receiver is listening: any transmission near it, the accomplice's included, sets it off. */
export function antennaLive(s: RunState): boolean {
  const b = s.bomb;
  if (!b || !b.gates.receiver || s.codeUnlocked) return false;
  const senso = b.wires.find((w) => w.role === "senso");
  return !(senso && s.cutIds.includes(senso.id));
}

/** What a call costs right now: airtime, doubled on a bad line, plus the ping it provokes. */
export function radioCost(s: RunState): number {
  if (!s.bomb || s.mode !== "ripresa") return 0;
  const air = RADIO_COST * (s.mods.includes("radio-disturbata") ? 2 : 1);
  return air + (antennaLive(s) ? tuningFor(s.bomb.difficulty, s.mods).pingCost : 0);
}

/** The accomplice reads the builder's drawings: counts and places, true every time, never which wire. */
export function radioAnswer(b: Bomb, ask: RadioAsk): string {
  switch (ask) {
    case "trappole": {
      const n = b.wires.filter((w) => w.role === "trappola").length;
      return n === 1
        ? t("Dallo schema, fra la cella e l'innesco c'è un tratto solo. Una trappola: trovala e non toccarla.")
        : t("Dallo schema conto {0} tratti fra la cella e l'innesco. {1} trappole: nessuna va toccata.", n, cap(numero(n)));
    }
    case "tagli":
      return cutsNeeded(b) > 1
        ? t("La linea dell'inibitore qui si sdoppia: due rami in parallelo. Un taglio non basta, ne servono due.")
        : t("La linea dell'inibitore è un ramo solo. Un taglio, quello giusto, e hai finito.");
    case "gemello":
      return b.twin !== null
        ? t("Sì. Sotto l'innesco ce n'è un altro, da {0} secondi. Cerca un terzo morsetto, con scritto TEST, e toglili il filo prima di aprire la linea.", b.twin)
        : t("No. Ho girato lo schema tre volte: un timer solo. Quando il display si ferma, è finita davvero.");
    case "rotti": {
      const n = b.wires.filter((w) => w.open).length;
      return n === 0
        ? t("Nessuno. Qui ogni filo intero conduce: se il multimetro dice aperto, è una perla di senso.")
        : t("{0}. {1} l'anima spezzata: non {2} per nessun percorso. Solo il multimetro te lo dice.", cap(numero(n)), n === 1 ? t("Sembra intero ma ha") : t("Sembrano interi ma hanno"), n === 1 ? t("conta") : t("contano"));
    }
    case "uv":
      return b.gates.keypad
        ? t("Chi l'ha costruito firma sempre nello stesso posto. Punta la lampada {0}. La cifra te la leggi tu.", UV_SPOTS[b.uvSpot])
        : t("Qui non c'è tastierino e non c'è codice: la UV lasciala in borsa.");
  }
}

const NUMERI = localized(["zero", "uno", "due", "tre", "quattro", "cinque", "sei", "sette", "otto", "nove"]);
function numero(n: number): string {
  return NUMERI[n] ?? String(n);
}

function onRadio(s: RunState, ask: RadioAsk): RunState {
  if (!live(s) || !s.bomb) return s;
  if (s.mods.includes("suggeritore-muto")) return say(s, t("Sulla radio c'è solo fruscio. In questa scena sei da solo."), "warn");
  const answer = radioAnswer(s.bomb, ask);
  if (s.asked.includes(ask)) return say(s, t("Radio, di nuovo: «{0}»", answer), "info");
  const ping = antennaLive(s) && s.mode === "ripresa";
  const n: RunState = { ...s, asked: [...s.asked, ask], secondsLeft: Math.max(1, s.secondsLeft - radioCost(s)) };
  return say(n, t("Radio: «{0}»{1}", answer, ping ? t(" La trasmissione sveglia l'antenna: ti costa anche un ping.") : ""), "warn");
}

/** What the prompter says next. In the code stage each line gives away one digit. */
function hintFor(s: RunState): { text: string; gives?: "uv" | "blinks" | "morse" } {
  const b = s.bomb!;
  if (b.gates.pressure && !s.pressureShunted) {
    return { text: t("Ponticella SW-A e SW-B, i due morsetti sulla chiusura, prima di usare il cacciavite.") };
  }
  if (!s.lidOpen) return { text: t("Cacciavite sulle chiusure: {0} si apre solo con la sicura inserita.", theCover(b)) };
  if (b.gates.cap && !s.capDumped) {
    return { text: t("Ponticella COND + sul CARICO FITTIZIO. Mai sull'INNESCO.") };
  }
  if (b.gates.keypad && !s.codeUnlocked) {
    if (!s.decoded.uv) {
      return { gives: "uv", text: t("Prima cifra: {0}. Sta {1}, e si legge solo con la lampada UV accesa.", b.code[0], UV_SPOTS[b.uvSpot]) };
    }
    if (!s.decoded.blinks) {
      return { gives: "blinks", text: t("Seconda cifra: {0}. Sono i lampi del cluster in un ciclo, contati a occhio.", b.code[1]) };
    }
    if (!s.decoded.morse) {
      return {
        gives: "morse",
        text: b.gates.receiver
          ? t("Terza cifra: {0}. Sono i battiti dell'antenna, che si sentono solo con lo stetoscopio sul ricevitore.", b.code[2])
          : t("Terza cifra: {0}. Senza antenna, è la riga del piatto che inizia con CIAK.", b.code[2]),
      };
    }
    return {
      text: t("Quarta cifra = fili meno trappole, ultima cifra del risultato. Contano i tratti che portano corrente da BAT + all'INNESCO. Codice: {0}.", b.code),
    };
  }
  const dialNote =
    b.gates.dial && b.dial && !s.dialMatched
      ? " " + t("Contatore B opzionale: {0}-{1}-{2}.", b.dial[0], b.dial[1], b.dial[2])
      : "";
  const tiltNote = b.gates.tilt && !s.tiltLocked ? t(" Serra il grano prima di maneggiare.") : "";
  const line = b.wires
    .filter((w) => w.role === "sicura" && !s.cutIds.includes(w.id))
    .map((w) => `${colorName(w.color).toLowerCase()} (${terminalLabel(w.a)} → ${terminalLabel(w.b)})`);
  return {
    text: t("La linea INIBITORE → BAT − passa da: {0}. Aprila con la tronchese: se resta un ramo in parallelo, serve un secondo taglio.{1}{2}", line.join(", "), dialNote, tiltNote),
  };
}

export interface Stage {
  id: string;
  label: string;
  done: boolean;
  optional?: boolean;
}

export function stages(s: RunState): Stage[] {
  const b = s.bomb;
  if (!b) return [];
  const out: Stage[] = [];
  if (b.gates.pressure) out.push({ id: "sw", label: t("Sicura copertura"), done: s.pressureShunted });
  out.push({ id: "open", label: t("Apertura"), done: s.lidOpen });
  if (b.gates.tilt) out.push({ id: "tilt", label: t("Blocco grano"), done: s.tiltLocked, optional: true });
  if (b.gates.cap) out.push({ id: "cap", label: t("Scarica di scena"), done: s.capDumped });
  if (b.gates.keypad) out.push({ id: "code", label: t("Codice"), done: s.codeUnlocked });
  if (b.gates.dial) out.push({ id: "dial", label: t("Contatore B"), done: s.dialMatched, optional: true });
  out.push({ id: "cut", label: t("Taglio inibitore"), done: s.phase === "safe" });
  return out;
}

export function formatClock(total: number): string {
  const s = Math.max(0, Math.ceil(total));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

export function tiltRatio(s: RunState): number {
  if (!s.bomb?.gates.tilt || s.tiltLocked) return 0;
  return Math.min(1, Math.hypot(s.attitude.x, s.attitude.z) / TILT_LIMIT);
}

function clamp(v: number, a: number, b: number) {
  return Math.max(a, Math.min(b, v));
}

function cap(word: string) {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

export function findWire(bomb: Bomb | null, id: string | null): Wire | null {
  if (!bomb || !id) return null;
  return bomb.wires.find((w) => w.id === id) ?? null;
}
