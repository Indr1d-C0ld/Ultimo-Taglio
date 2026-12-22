import { retitle } from "./generate";
import { create } from "zustand";
import { beep, blip, boom, clamp, clap, click, holdAudio, hushVoice, openStudio, radioVoice, setHouse, setLevels, setMuted, setTension, snip, startScore, stopScore, unlatch, unlockAudio, win } from "./audio";
import { GUIDE } from "./guide";
import { loadLang, setLang, storeLang, type Lang } from "./i18n";
import { initialState, radioAnswer, reduce } from "./logic";
import {
  activeProfile,
  addRun,
  createProfile,
  deleteProfile,
  importProfile,
  loadSave,
  selectProfile,
  type Save,
} from "./save";
import { loadSettings, storeSettings, type Quality, type Settings } from "./settings";
import { earnedAwards, recordOf, type RunRecord } from "./stats";
import type { Action, RunState, Tool } from "./types";

// Before anything is written: the guest's name and the first log line are already in one language or the other.
setLang(loadLang());
if (typeof document !== "undefined") document.documentElement.lang = loadLang();

export const fx = { shake: 0 };

function readFlag(key: string, fallback: boolean): boolean {
  try {
    const raw = typeof localStorage === "undefined" ? null : localStorage.getItem(key);
    return raw === null ? fallback : raw === "1";
  } catch {
    return fallback;
  }
}

function writeFlag(key: string, value: boolean) {
  try {
    localStorage.setItem(key, value ? "1" : "0");
  } catch {
    // A preference that cannot be saved still applies for this session.
  }
}

interface UiState {
  lang: Lang;
  chooseLang: (lang: Lang) => void;
  /** Models and typefaces are in: until then the clock does not run. */
  ready: boolean;
  setReady: (ready: boolean) => void;
  /** The scene is stopped and the bench covered. */
  paused: boolean;
  setPaused: (paused: boolean) => void;
  settings: Settings;
  setSettings: (patch: Partial<Settings>) => void;
  /** The game changed the picture level by itself; the player is told only when something was taken away. */
  autoSettle: (quality: Quality, lighter: boolean) => void;
  /** Passing word on screen: the level the picture was taken down to. Whoever shows it drops it. */
  notice: { quality: Quality } | null;
  dropNotice: () => void;
  /** The control room: volumes, picture, commands. */
  regia: boolean;
  toggleRegia: () => void;
  /** The guided rehearsal: a teacher at the shoulder, one step at a time. */
  guided: boolean;
  startGuided: () => void;
  /** The tool held before this one, for the swap key. */
  lastTool: Tool;
  archive: boolean;
  sound: boolean;
  /** Mirror of what is in storage, so the screens re-render when it changes. */
  save: Save;
  lastRun: RunRecord | null;
  /** Awards unlocked by the scene that just ended. */
  newAwards: string[];
  /** What the pointer is over on the bench: "t:" terminal, "w:" wire, "m:" module. */
  hoverId: string | null;
  setHover: (id: string | null) => void;
  /** Module the camera is parked on for a close look. */
  inspectId: string | null;
  setInspect: (id: string | null) => void;
  /** Bloom, depth of field and vignette. Off for a machine that struggles with them. */
  effects: boolean;
  toggleEffects: () => void;
  /** The circuit notebook, floating over the bench. */
  notebook: boolean;
  /** The first reading of a scene is on the schematic and the player has not opened it yet. */
  notebookNudge: boolean;
  toggleNotebook: () => void;
  /** Counts scenes started, so the opening slate replays on every take. */
  take: number;
  /** The campaign screen. */
  film: boolean;
  toggleFilm: () => void;
  /** The player's own jottings for the four code digits. The game never fills or checks them. */
  codePad: string[];
  setPad: (index: number, value: string) => void;
  panel: Panel | null;
  /** The run the scene sheet is showing; null means the latest. */
  viewRun: RunRecord | null;
  openPanel: (panel: Panel, run?: RunRecord) => void;
  closePanel: () => void;
  profileCreate: (name: string) => void;
  profileSelect: (id: string) => void;
  profileDelete: (id: string) => void;
  profileImport: (code: string) => string | null;
  dispatch: (action: Action) => void;
  toggleArchive: () => void;
  toggleSound: () => void;
}

export type Panel = "partita" | "carriera" | "fama" | "graduatoria" | "premi" | "camerino";

export type GameStore = RunState & UiState;

/** Files a finished scene in the active performer's register. */
function file(state: RunState, outcome: "safe" | "boom" | "abort"): Partial<UiState> {
  const run = recordOf(state, Date.now(), outcome);
  if (!run) return {};
  const before = new Set(earnedAwards(activeProfile(loadSave()).runs));
  const save = addRun(run);
  const newAwards = earnedAwards(activeProfile(save).runs).filter((id) => !before.has(id));
  return { save, lastRun: run, newAwards };
}

function toRun(s: GameStore): RunState {
  return {
    phase: s.phase,
    mode: s.mode,
    difficulty: s.difficulty,
    seed: s.seed,
    bomb: s.bomb,
    secondsLeft: s.secondsLeft,
    timeAcc: s.timeAcc,
    lidOpen: s.lidOpen,
    pressureShunted: s.pressureShunted,
    tiltLocked: s.tiltLocked,
    capDumped: s.capDumped,
    codeUnlocked: s.codeUnlocked,
    dialMatched: s.dialMatched,
    dialDigits: s.dialDigits,
    keypad: s.keypad,
    displayDead: s.displayDead,
    ledsBlind: s.ledsBlind,
    uv: s.uv,
    xray: s.xray,
    exploded: s.exploded,
    tool: s.tool,
    selectedId: s.selectedId,
    probeA: s.probeA,
    pendingJumper: s.pendingJumper,
    jumpers: s.jumpers,
    cutIds: s.cutIds,
    knownWireIds: s.knownWireIds,
    notes: s.notes,
    log: s.log,
    logSeq: s.logSeq,
    hintsUsed: s.hintsUsed,
    asked: s.asked,
    mistakes: s.mistakes,
    attitude: s.attitude,
    listenLeft: s.listenLeft,
    listenKind: s.listenKind,
    decoded: s.decoded,
    dialPenalty: s.dialPenalty,
    pingCount: s.pingCount,
    forceNicks: s.forceNicks,
    endReason: s.endReason,
    markedIds: s.markedIds,
    cellSpare: s.cellSpare,
    warned30: s.warned30,
    bridge: s.bridge,
    bridgeHot: s.bridgeHot,
    bridgeCause: s.bridgeCause,
    bridgeWarned: s.bridgeWarned,
    endCause: s.endCause,
    tally: s.tally,
    rush: s.rush,
    twinLeft: s.twinLeft,
    mods: s.mods,
    campaign: s.campaign,
    chain: s.chain,
  };
}

export const useGame = create<GameStore>((set, get) => ({
  ...initialState(),
  lang: loadLang(),
  chooseLang: (lang) => {
    if (get().lang === lang) return;
    setLang(lang);
    storeLang(lang);
    if (typeof document !== "undefined") document.documentElement.lang = lang;
    // The log keeps what was said in the language it was said in; names and plates change on the bench.
    const bomb = get().bomb;
    set({ lang, ...(bomb ? { bomb: retitle(bomb) } : {}) });
  },
  archive: false,
  sound: readFlag("ultimo-taglio-suono", true),
  ready: false,
  setReady: (ready) => {
    if (get().ready !== ready) set({ ready });
  },
  paused: false,
  setPaused: (paused) => {
    const st = get();
    if (st.paused === paused || (paused && st.phase !== "play")) return;
    holdAudio(paused);
    set({ paused, ...(paused ? { hoverId: null } : {}) });
  },
  settings: loadSettings(),
  setSettings: (patch) => {
    const settings = { ...get().settings, ...patch };
    setLevels(settings);
    storeSettings(settings);
    set({ settings });
  },
  notice: null,
  autoSettle: (quality, lighter) => {
    get().setSettings({ quality });
    set({ notice: lighter ? { quality } : null });
  },
  dropNotice: () => set({ notice: null }),
  regia: false,
  toggleRegia: () => set({ regia: !get().regia }),
  guided: false,
  startGuided: () => {
    get().dispatch({ type: "start", seed: GUIDE.seed, difficulty: GUIDE.difficulty, mode: "prova" });
    set({ guided: true });
  },
  lastTool: "occhio",
  dispatch: (action) => {
    const prev = get();
    // A paused scene can only be left or started over.
    if (prev.paused) {
      if (action.type !== "start" && action.type !== "abort") return;
      get().setPaused(false);
    }
    if (action.type === "start" || action.type === "pointer-terminal" || action.type === "keypad") unlockAudio();
    const next = reduce(toRun(prev), action);
    if (prev.phase === "play" && next.phase === "boom") fx.shake = 0.28;
    // The score runs under the scene whatever the sound switch says; the switch only mutes it.
    if (action.type === "start") {
      startScore();
      if (prev.sound) clap();
    } else if (prev.phase === "play" && next.phase !== "play") {
      stopScore();
    } else if (action.type === "tick" && next.phase === "play" && next.bomb) {
      const clock = next.mode === "ripresa" ? 1 - next.secondsLeft / next.bomb.seconds : 0.2;
      if (next.twinLeft !== null) setTension(1);
      else setTension(Math.max(clock, next.bridgeHot ? 0.6 + next.bridge * 0.4 : 0) + (next.rush ? 0.25 : 0));
    }
    if (prev.phase === "play" && next.phase === "safe") fx.shake = 0.06;
    if (prev.phase === "play" && next.phase !== "play") hushVoice();
    if (prev.sound) {
      // The accomplice and the prompter both come over the radio: static, then the line read aloud.
      if ((action.type === "radio" || action.type === "hint") && next.logSeq > prev.logSeq && next.phase === "play") {
        const spoken = action.type === "radio" && next.bomb && next.asked.includes(action.ask) ? radioAnswer(next.bomb, action.ask) : next.log.at(-1)!.text;
        radioVoice(spoken);
      }
      if (next.cutIds.length > prev.cutIds.length) snip();
      if (next.tally.probes > prev.tally.probes) blip();
      if (next.jumpers.length > prev.jumpers.length) clamp();
      if (prev.phase === "play" && next.lidOpen && !prev.lidOpen) unlatch();
      if (prev.phase === "play" && (action.type === "keypad" || action.type === "dial")) click();
      if (prev.phase === "play" && next.phase === "boom") boom();
      else if (prev.phase === "play" && next.phase === "safe") win();
      else if (next.phase === "play" && next.twinLeft !== null && prev.twinLeft !== null && next.twinLeft < prev.twinLeft) beep(1760);
      else if (prev.twinLeft === null && next.twinLeft !== null) beep(220);
      else if (
        next.phase === "play" &&
        next.mode === "ripresa" &&
        next.secondsLeft < prev.secondsLeft &&
        prev.phase === "play"
      ) {
        beep(next.secondsLeft <= 5 ? 1760 : next.secondsLeft <= 10 ? 1400 : 880);
      }
    }
    let filed: Partial<UiState> = action.type === "tool" && action.tool !== prev.tool ? { lastTool: prev.tool } : {};
    if (prev.phase === "play" && (next.phase === "safe" || next.phase === "boom")) {
      filed = file(next, next.phase);
    } else if (action.type === "abort" && prev.phase === "play" && prev.tally.elapsed >= 10) {
      filed = file(toRun(prev), "abort");
    }
    if (action.type === "start") set({ ...next, ...filed, archive: false, panel: null, film: false, guided: false, lastTool: "occhio", take: prev.take + 1, notebook: false, notebookNudge: false, newAwards: [], inspectId: null, hoverId: null, codePad: ["", "", "", ""] });
    else if (action.type === "abort") set({ ...next, ...filed, inspectId: null, hoverId: null });
    // The first reading of a scene points at the notebook instead of opening it: the sheet is
    // wide, and landing on the bench mid-measurement it would cover the very posts being probed.
    else if (prev.knownWireIds.length === 0 && next.knownWireIds.length === 1) set({ ...next, ...filed, notebookNudge: !prev.notebook });
    // The scene is over: the notebook folds away so the end card is not hidden behind it.
    else if (prev.phase === "play" && next.phase !== "play") set({ ...next, ...filed, notebook: false, notebookNudge: false });
    else set({ ...next, ...filed });
  },
  save: loadSave(),
  lastRun: null,
  newAwards: [],
  hoverId: null,
  setHover: (hoverId) => {
    if (get().hoverId !== hoverId) set({ hoverId });
  },
  inspectId: null,
  setInspect: (inspectId) => set(inspectId ? { inspectId, selectedId: inspectId } : { inspectId: null }),
  effects: readFlag("ultimo-taglio-effetti", true),
  toggleEffects: () => {
    const effects = !get().effects;
    writeFlag("ultimo-taglio-effetti", effects);
    set({ effects });
  },
  notebook: false,
  notebookNudge: false,
  toggleNotebook: () => set({ notebook: !get().notebook, notebookNudge: false }),
  take: 0,
  film: false,
  toggleFilm: () => set({ film: !get().film }),
  codePad: ["", "", "", ""],
  setPad: (index, value) => {
    const codePad = [...get().codePad];
    codePad[index] = value.replace(/[^0-9]/g, "").slice(-1);
    set({ codePad });
  },
  panel: null,
  viewRun: null,
  openPanel: (panel, run) => set({ panel, viewRun: run ?? null }),
  closePanel: () => set({ panel: null, viewRun: null }),
  profileCreate: (name) => set({ save: createProfile(name), lastRun: null, newAwards: [] }),
  profileSelect: (id) => set({ save: selectProfile(id), lastRun: null, newAwards: [] }),
  profileDelete: (id) => set({ save: deleteProfile(id), lastRun: null, newAwards: [] }),
  profileImport: (code) => {
    const { save, error } = importProfile(code);
    set({ save });
    return error ?? null;
  },
  toggleArchive: () => {
    const st = get();
    if (!st.archive && st.phase === "play" && st.mods.includes("copione-strappato")) st.dispatch({ type: "archive-denied" });
    else set({ archive: !st.archive });
  },
  toggleSound: () => {
    const sound = !get().sound;
    setMuted(!sound);
    writeFlag("ultimo-taglio-suono", sound);
    set({ sound });
  },
}));

export function emitView(type: "zoom-in" | "zoom-out" | "reset" | "focus") {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("ut-view", { detail: type }));
}

setLevels(useGame.getState().settings);
setMuted(!useGame.getState().sound);

/** How much of the studio is lit: the UV lamp and the blackout turn it off, an explosion takes it with it. */
export const houseLights = (s: Pick<GameStore, "phase" | "uv" | "mods">) =>
  s.phase === "boom" ? 0.12 : s.uv && s.phase !== "boot" ? 0.05 : s.phase === "play" && s.mods.includes("luci-basse") ? 0.02 : 1;

// What is switched on can be heard as well as seen.
useGame.subscribe((s, p) => {
  if (s.phase === p.phase && s.uv === p.uv && s.xray === p.xray && s.mods === p.mods && s.listenLeft > 0 === p.listenLeft > 0) return;
  const on = s.phase !== "boot";
  setHouse({ lights: houseLights(s), uv: s.uv && on, xray: s.xray && s.phase === "play", blast: s.phase === "boom", listening: s.phase === "play" && s.listenLeft > 0 });
});

if (typeof document !== "undefined") {
  // Leaving the tab stops the frame loop, and with it the clock: say so, instead of letting the set play to nobody.
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) useGame.getState().setPaused(true);
    holdAudio(document.hidden || useGame.getState().paused);
  });
  // Browsers let a page sound only after a gesture. With the sound off there is no need of one.
  const wake = () => {
    if (!useGame.getState().sound) return;
    openStudio();
    for (const type of ["pointerdown", "keydown"]) document.removeEventListener(type, wake);
  };
  for (const type of ["pointerdown", "keydown"]) document.addEventListener(type, wake);
}
