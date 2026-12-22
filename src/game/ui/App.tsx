import { locale, localized, t } from "../i18n";
import {
  Battery,
  BookOpen,
  Boxes,
  Cable,
  Check,
  ChevronRight,
  Crosshair,
  Eye,
  Hand,
  Hexagon,
  Link2,
  Pause,
  Play,
  RotateCcw,
  Scan,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Stethoscope,
  Sun,
  Tag,
  Trophy,
  Unplug,
  Volume2,
  VolumeX,
  Wrench,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { Component, useEffect, useMemo, useState, type ComponentType, type ReactNode } from "react";
import { ARTICLES, DIFFICULTY_COPY, disclaimer } from "../catalog";
import { wireSeat, type NetView } from "../circuit";
import { ARCHETYPES } from "../generate";
import { KIT, KIT_GROUPS, fitLine, kitItem } from "../kit";
import { RADIO_ASKS, antennaLive, findWire, formatClock, radioAnswer, radioCost, stages, tiltRatio } from "../logic";
import { colorHex, colorName, terminalLabel } from "../palette";
import { randomSeed } from "../rng";
import { activeProfile, markRead, profileName } from "../save";
import { AWARDS, GRADES, dailySeed } from "../stats";
import { Records } from "./Records";
import { Film } from "./Film";
import { Notebook } from "./Notebook";
import { Kbd, LangSwitch, Regia } from "./Regia";
import { guideStep } from "../guide";
import { parseChallenge } from "../share";
import { ShareButton } from "./Share";
import { Readout } from "./Readout";
import { chainDifficulty, chainResults, chainSeed, firstLink, nextLink } from "../sequence";
import { MODIFIERS, modBonus, toggleMod, nextScene, sceneById, stopLine, ciakOf, filmProgress } from "../campaign";
import { emitView, useGame } from "../store";
import { TUNING, tuningFor } from "../tuning";
import type { Difficulty, Mode, Modifier, ModuleKind, Tool } from "../types";

const ICONS: Record<Tool, ComponentType<{ className?: string }>> = {
  occhio: Eye,
  multimetro: Cable,
  tronchese: Scissors,
  cacciavite: Wrench,
  brugola: Hexagon,
  ponticello: Link2,
  pinzette: Unplug,
  stetoscopio: Stethoscope,
  nastro: Tag,
  pila: Battery,
  maneggio: Hand,
  uv: Sun,
};

const MODULE_BLURB: Record<ModuleKind, string> = localized({
  timer: "Display di scena. Se si spegne, il tempo continua lo stesso.",
  harness: "Giunti e bus. Un ramo cieco può vestirsi come il tratto che continua verso l'innesco.",
  battery: "Cella di palco. Il positivo alimenta il timer e spesso una trappola.",
  detonator: "Tubo di repertorio con un ponte di scena. Sale solo se forzi una guardia. INIBITORE è il taglio, a relè aperto.",
  cap: "Scarica di copione. Solo il carico fittizio è un ponticello lecito.",
  keypad: "Quattro cifre, tutte da trovare di persona: UV, lampi del cluster, battiti dell'antenna o riga CIAK, poi fili meno trappole.",
  tilt: "Pallina in un tubo. Il maneggio la muove; la camera no. La brugola la blocca.",
  receiver: "Batte la terza cifra, ma si sente solo con lo stetoscopio. Ruba secondi finché il codice non la zittisce.",
  leds: "I lampi fra una pausa e l'altra sono la seconda cifra. Si contano a occhio: avvicinati.",
  dial: "Tre ruote opzionali. Evitano il salto di tempo a metà scena.",
  plate: "Gli ordini sul metallo mentono. Formula e riga CIAK no.",
});

export function App() {
  // Nothing below is memoised: when the language changes, this one subscription redraws every word on screen.
  useGame((s) => s.lang);
  const phase = useGame((s) => s.phase);
  const archive = useGame((s) => s.archive);
  const endKey = useGame((s) => s.endReason);
  const quality = useGame((s) => s.settings.quality);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const st = useGame.getState();
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      // Browser shortcuts (reload, find, copy) are not ours to answer.
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === "Escape") {
        if (st.regia) st.toggleRegia();
        else if (st.paused) st.setPaused(false);
        else if (st.film) st.toggleFilm();
        else if (st.panel) st.closePanel();
        else if (st.inspectId && !st.archive) st.setInspect(null);
        else st.toggleArchive();
        return;
      }
      if (st.archive || st.panel || st.film || st.regia || st.phase !== "play") return;
      const key = event.key.toLowerCase();
      if (key === "p") st.setPaused(!st.paused);
      if (st.paused) return;
      const item = KIT.find((k) => k.key === key);
      if (item) st.dispatch({ type: "tool", tool: item.id });
      if (key === "q") st.dispatch({ type: "tool", tool: st.lastTool });
      if (event.key === "t" || event.key === "T") st.toggleNotebook();
      if (event.key === "e" || event.key === "E") st.dispatch({ type: "toggle", key: "exploded" });
      if (event.key === "x" || event.key === "X") st.dispatch({ type: "toggle", key: "xray" });
      if (event.key === "u" || event.key === "U") st.dispatch({ type: "toggle", key: "uv" });
      if (event.key === "f" || event.key === "F") emitView("focus");
      if (event.key === "r" || event.key === "R") emitView("reset");
      // On a focused button Enter already means "press it".
      if (event.key === "Enter" && target?.tagName !== "BUTTON") st.dispatch({ type: "keypad", key: "OK" });
      if (event.key === "Backspace") st.dispatch({ type: "keypad", key: "C" });
      if (/^[0-9]$/.test(event.key)) st.dispatch({ type: "keypad", key: event.key });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="app-root flex flex-col" data-quality={quality}>
      <Header />
      <div className="relative min-h-0 flex-1">
        <div className="absolute inset-0" style={{ touchAction: "none" }}>
          <Viewport />
        </div>
        <div className="pointer-events-none absolute inset-0 z-10 flex">
          <ToolRail />
          <div className="relative min-w-0 flex-1">
            {phase === "boot" && (
              <Boot />
            )}
            {(phase === "boom" || phase === "safe") && (
              <div className="pointer-events-none absolute inset-0">
                <div
                  key={endKey}
                  className={`pointer-events-none absolute inset-0 ${phase === "boom" ? "bg-accent flash-boom" : "bg-ok flash-safe"}`}
                />
                <div key={`card-${endKey}`} className="end-late pointer-events-none absolute inset-0 flex items-end justify-center p-3 md:items-center">
                  <EndCard />
                </div>
              </div>
            )}
            {phase === "play" && <div className="viewfinder" aria-hidden="true" />}
            <OpeningSlate />
            <TiltGauge />
            <BridgeMeter />
            <InspectBar />
            <SceneRules />
            <Notebook />
            <NotebookNudge />
            <HoverChip />
            <PictureNotice />
          </div>
          <Dossier />
        </div>
        <PauseCurtain />
      </div>
      <LogBar />
      {archive && <Archive />}
      <Records />
      <Film />
      <Regia />
    </div>
  );
}

function Viewport() {
  const [View, setView] = useState<ComponentType | null>(null);
  useEffect(() => {
    // Displays and key legends are painted on canvas once: the typeface has to be there first.
    const type = Promise.all(['600 16px "IBM Plex Mono"', '600 16px "Oswald Variable"'].map((f) => document.fonts?.load(f))).catch(() => []);
    void Promise.all([import("../scene/BombCanvas"), type]).then(([mod]) => setView(() => mod.BombCanvas));
  }, []);
  if (!View) {
    return (
      <div className="flex h-full items-center justify-center bg-bg">
        <p className="font-display text-2xl tracking-widest text-muted">{t("CARICAMENTO SET")}</p>
      </div>
    );
  }
  return (
    <SceneBoundary>
      <View />
    </SceneBoundary>
  );
}

/** Without WebGL the renderer throws on mount; keep the rest of the app alive. */
class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 bg-bg p-6 text-center">
        <p className="font-display text-2xl tracking-widest text-fg">{t("SET NON DISPONIBILE")}</p>
        <p className="max-w-sm text-sm text-muted">{t("Il banco 3D ha bisogno di WebGL, che questo browser non offre o ha disattivato.")}</p>
      </div>
    );
  }
}

function Header() {
  const phase = useGame((s) => s.phase);
  const bomb = useGame((s) => s.bomb);
  const seconds = useGame((s) => s.secondsLeft);
  const mode = useGame((s) => s.mode);
  const dead = useGame((s) => s.displayDead);
  const sound = useGame((s) => s.sound);
  const toggleSound = useGame((s) => s.toggleSound);
  const toggleArchive = useGame((s) => s.toggleArchive);
  const openPanel = useGame((s) => s.openPanel);
  const paused = useGame((s) => s.paused);
  const setPaused = useGame((s) => s.setPaused);
  const toggleRegia = useGame((s) => s.toggleRegia);
  const progress = useGame((s) =>
    s.bomb
      ? `${s.phase}|${s.pressureShunted}|${s.lidOpen}|${s.tiltLocked}|${s.capDumped}|${s.codeUnlocked}|${s.dialMatched}`
      : "",
  );
  const list = progress ? stages(useGame.getState()) : [];
  const twin = useGame((s) => (s.phase === "play" ? s.twinLeft : null));
  const urgent = phase === "play" && mode === "ripresa" && (seconds <= 15 || twin !== null);

  return (
    <header className="masthead z-20 flex h-15 shrink-0 items-center gap-4 px-4">
      <div className="min-w-0 shrink-0">
        <p className="font-display text-xl leading-none tracking-[0.18em] text-fg">ULTIMO TAGLIO</p>
        <p className="mt-1 max-w-64 truncate text-xs leading-none text-muted">{bomb ? bomb.title : t("Sala prova · copione di scena")}</p>
      </div>
      {phase === "play" && <FilmStrip list={list} />}
      <div className="ml-auto flex shrink-0 items-center gap-2">
        {phase !== "boot" && (
          <div className={`lcd-window ${urgent ? "lcd-hot" : ""}`}>
            <Readout text={twin !== null ? formatClock(twin) : (phase === "play" && !dead) || phase === "safe" || phase === "boom" ? formatClock(seconds) : "--:--"} />
          </div>
        )}
        {twin !== null && <p className="text-xs tracking-widest text-accent">{t("GEMELLO")}</p>}
        <PingReadout />
        {phase !== "boot" && <div className="text-xs text-muted">
          <p className="flex items-center gap-1.5 tracking-wider">
            <span className={`size-2 rounded-full ${mode === "ripresa" && phase === "play" && !paused ? "rec-dot" : "bg-faint"}`} />
            {mode === "prova" ? t("PROVA") : t("RIPRESA")}
          </p>
          {dead && phase === "play" && <p className="text-lcd">{t("display spento")}</p>}
        </div>}
        {phase === "play" && (
          <IconButton label={paused ? t("Riprendi (P)") : t("Pausa (P)")} onClick={() => setPaused(!paused)}>
            {paused ? <Play className="size-4" /> : <Pause className="size-4" />}
          </IconButton>
        )}
        <IconButton label={sound ? t("Suono acceso") : t("Suono spento")} onClick={toggleSound}>
          {sound ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
        </IconButton>
        <LangSwitch />
        <IconButton label={t("Regia: suono, immagine, comandi")} onClick={toggleRegia}>
          <SlidersHorizontal className="size-4" />
        </IconButton>
        <IconButton label={t("Registro e statistiche")} onClick={() => openPanel(phase === "boot" ? "carriera" : "partita")}>
          <Trophy className="size-4" />
        </IconButton>
        <IconButton label={t("Archivio di scena")} onClick={toggleArchive}>
          <BookOpen className="size-4" />
        </IconButton>
      </div>
    </header>
  );
}

/** The scene as a strip of film: frames already shot are exposed, the next one is in the gate. */
function FilmStrip({ list }: { list: ReturnType<typeof stages> }) {
  const next = list.findIndex((stage) => !stage.done && !stage.optional);
  return (
    <ol className="film-strip flex min-w-0">
      {list.map((stage, i) => (
        <li key={stage.id} title={stage.label} className={`film-frame ${stage.done ? "film-done" : i === next ? "film-gate" : ""}`}>
          {stage.done ? <Check className="size-3 shrink-0" /> : <span className="font-mono text-[10px]">{i + 1}</span>}
          <span className={i === next ? "" : "hidden min-[1760px]:inline"}>{stage.label}</span>
        </li>
      ))}
    </ol>
  );
}

function PingReadout() {
  const label = useGame((s) => {
    if (s.phase !== "play" || s.mode !== "ripresa" || !s.bomb?.gates.receiver || s.codeUnlocked) return "";
    const senso = s.bomb.wires.find((w) => w.role === "senso");
    if (senso && s.cutIds.includes(senso.id)) return "";
    const elapsed = s.bomb.seconds - s.secondsLeft;
    const every = tuningFor(s.bomb.difficulty, s.mods).pingEvery;
    const mod = elapsed % every;
    const until = mod === 0 ? every : every - mod;
    return t("ping {0}s", Math.ceil(until));
  });
  if (!label) return null;
  return <p className="whitespace-nowrap text-[10px] tracking-widest text-accent">{label}</p>;
}

function ToolRail() {
  const phase = useGame((s) => s.phase);
  if (phase === "boot") return null;
  return (
    <div className="pointer-events-auto side side-left flex w-60 shrink-0 flex-col">
      <KitList />
    </div>
  );
}

/** One line per tool, all in sight on any monitor; what a tool is for is told below, for the one pointed at or in hand. */
function KitList() {
  const tool = useGame((s) => s.tool);
  const dispatch = useGame((s) => s.dispatch);
  const phase = useGame((s) => s.phase);
  const cell = useGame((s) => s.cellSpare);
  const wanted = useGame((s) => (s.guided ? guideStep(s, s.codePad)?.tool : undefined));
  const [look, setLook] = useState<Tool | null>(null);
  const shown = kitItem(look ?? tool);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <p className="border-b border-line px-3 py-2 font-display text-sm tracking-[0.18em] text-fg">{t("BORSA DI SCENA")}</p>
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-2" onMouseLeave={() => setLook(null)}>
        {KIT_GROUPS.map((group) => (
          <div key={group.id}>
            <p className="px-1 text-[10px] tracking-[0.2em] text-lcd">{group.label.toUpperCase()}</p>
            <div className="mt-0.5 space-y-0.5">
              {KIT.filter((item) => item.group === group.id).map((item) => {
                const Icon = ICONS[item.id];
                const spent = item.id === "pila" && !cell;
                const on = tool === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={phase !== "play"}
                    aria-pressed={on}
                    onMouseEnter={() => setLook(item.id)}
                    onFocus={() => setLook(item.id)}
                    onBlur={() => setLook(null)}
                    onClick={() => dispatch({ type: "tool", tool: item.id })}
                    className={`tool flex h-8 w-full items-center gap-2 rounded-sm border px-2 text-left text-sm short:h-7 ${on ? "tool-on text-fg" : wanted === item.id ? "guide-aim border-lcd text-fg" : "border-transparent text-muted hover:border-line hover:text-fg"} ${spent ? "opacity-50" : ""}`}
                  >
                    <Icon className="size-4 shrink-0" />
                    <span className="min-w-0 flex-1 truncate">{spent ? t("Pila esaurita") : item.label}</span>
                    <Kbd>{item.key.toUpperCase()}</Kbd>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
        <div>
          <p className="px-1 text-[10px] tracking-[0.2em] text-lcd">{t("SGUARDI")}</p>
          <div className="mt-1 grid grid-cols-4 gap-1 short:grid-cols-8 short:gap-0.5">
            <ViewButtons disabled={phase !== "play"} />
          </div>
        </div>
      </div>
      <div className="min-h-24 shrink-0 border-t border-line px-3 py-2 text-xs leading-snug text-muted">
        <p className="font-display tracking-[0.12em] text-fg">{shown.label}</p>
        <p className="text-lcd">{shown.fits}</p>
        <p className="mt-0.5">{shown.blurb}</p>
      </div>
    </div>
  );
}

function ViewButtons({ disabled }: { disabled: boolean }) {
  const uv = useGame((s) => s.uv);
  const xray = useGame((s) => s.xray);
  const exploded = useGame((s) => s.exploded);
  const dispatch = useGame((s) => s.dispatch);
  const effects = useGame((s) => s.effects);
  const toggleEffects = useGame((s) => s.toggleEffects);
  return (
    <>
      <RailButton label={t("Ultravioletto (U)")} active={uv} disabled={disabled} onClick={() => dispatch({ type: "toggle", key: "uv" })}>
        <Sun className="size-4" />
      </RailButton>
      <RailButton label={t("Raggi (X)")} active={xray} disabled={disabled} onClick={() => dispatch({ type: "toggle", key: "xray" })}>
        <Scan className="size-4" />
      </RailButton>
      <RailButton label={t("Esploso (E)")} active={exploded} disabled={disabled} onClick={() => dispatch({ type: "toggle", key: "exploded" })}>
        <Boxes className="size-4" />
      </RailButton>
      <RailButton label={t("Inquadra (F)")} disabled={disabled} onClick={() => emitView("focus")}>
        <Crosshair className="size-4" />
      </RailButton>
      <RailButton label={t("Zoom avanti")} disabled={disabled} onClick={() => emitView("zoom-in")}>
        <ZoomIn className="size-4" />
      </RailButton>
      <RailButton label={t("Zoom indietro")} disabled={disabled} onClick={() => emitView("zoom-out")}>
        <ZoomOut className="size-4" />
      </RailButton>
      <RailButton label={t("Camera a casa (R)")} disabled={disabled} onClick={() => emitView("reset")}>
        <RotateCcw className="size-4" />
      </RailButton>
      <RailButton label={effects ? t("Effetti di lente: accesi") : t("Effetti di lente: spenti")} active={effects} onClick={toggleEffects}>
        <Sparkles className="size-4" />
      </RailButton>
    </>
  );
}

function OpeningSlate() {
  const take = useGame((s) => s.take);
  const title = useGame((s) => s.bomb?.title ?? "");
  const phase = useGame((s) => s.phase);
  const performer = useGame((s) => profileName(activeProfile(s.save)));
  const film = useGame((s) => sceneById(s.campaign)?.title ?? (s.chain ? t("Piano sequenza · scena {0}", s.chain.index + 1) : ""));
  // Which take of this very scene: earlier attempts on the same seed and part, plus this one.
  const ciak = useGame((s) => 1 + activeProfile(s.save).runs.filter((r) => r.seed === s.seed && r.difficulty === s.difficulty).length);
  if (phase !== "play" || !take) return null;
  const [scene, shell] = title.split(" — ");
  return (
    <div key={take} className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
      <div className="letterbox top-0" />
      <div className="letterbox bottom-0" />
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="slate-card w-80 font-mono text-fg">
          <div className="slate-arm" />
          <div className="slate-arm slate-arm-fixed" />
          <div className="slate-board p-4">
          <p className="border-b border-fg pb-1 font-display text-xl tracking-[0.2em]">ULTIMO TAGLIO</p>
          <div className="mt-2 grid grid-cols-2 gap-x-3 text-sm">
            <p className="text-muted">{t("SCENA")}</p>
            <p className="text-right">{scene?.replace(/^\D+/, "") ?? ""}</p>
            <p className="text-muted">{t("CIAK")}</p>
            <p className="text-right text-lcd">{ciak}</p>
            <p className="text-muted">{t("INTERPRETE")}</p>
            <p className="truncate text-right">{performer}</p>
          </div>
          <p className="mt-2 border-t border-fg pt-1 text-xs text-muted">{film || shell}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Names whatever the pointer is over, so the bench can be read without opening the sheet. */
function HoverChip() {
  const text = useGame((s) => {
    const bomb = s.bomb;
    if (!bomb || !s.hoverId || s.phase === "boot") return "";
    const kind = s.hoverId[0];
    const id = s.hoverId.slice(2);
    if (kind === "t") return t("Morsetto {0}", terminalLabel(id));
    if (kind === "w") {
      const wire = bomb.wires.find((w) => w.id === id);
      if (!wire) return "";
      const ends = s.knownWireIds.includes(id) ? `${terminalLabel(wire.a)} → ${terminalLabel(wire.b)}` : t("capi non misurati");
      return t("Filo {0} · {1}{2}", colorName(wire.color).toLowerCase(), ends, s.cutIds.includes(id) ? t(" · tagliato") : "");
    }
    const mod = bomb.modules.find((m) => m.id === id);
    if (!mod) return "";
    return s.inspectId === id ? mod.name : t("{0} · doppio clic per ispezionare", mod.name);
  });
  if (!text) return null;
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center px-3">
      <p className="panel px-3 py-1 font-mono text-xs text-fg">{text}</p>
    </div>
  );
}

/** The game has made the picture lighter by itself: say it once, and where to change it back. */
function PictureNotice() {
  const notice = useGame((s) => s.notice);
  const drop = useGame((s) => s.dropNotice);
  useEffect(() => {
    if (!notice) return;
    // Seven seconds of moving picture, not of clock: the change that brings the notice also stalls
    // the screen, and the slower the machine the less of a plain timeout would be left to read it.
    let shown = 0;
    let last = performance.now();
    let id = requestAnimationFrame(function count(now) {
      shown += Math.min(now - last, 200);
      last = now;
      if (shown >= 7000) drop();
      else id = requestAnimationFrame(count);
    });
    return () => cancelAnimationFrame(id);
  }, [notice, drop]);
  if (!notice) return null;
  return (
    <div role="status" className="pointer-events-none absolute inset-x-0 bottom-14 flex justify-center px-3">
      <p className="panel px-3 py-1.5 text-xs text-fg">
        {notice.quality === "media" ? t("Il computer faticava: qualità dell'immagine portata a media.") : t("Il computer faticava: qualità dell'immagine portata a bassa.")}
        <span className="ml-2 text-muted">{t("Si cambia in Regia.")}</span>
      </p>
    </div>
  );
}

/** The rules this campaign scene adds, kept in sight while it is being shot. */
function SceneRules() {
  const mods = useGame((s) => s.mods);
  const phase = useGame((s) => s.phase);
  const title = useGame((s) => sceneById(s.campaign)?.title ?? (s.mods.length ? t("Regole di scena") : ""));
  if (phase !== "play" || !title) return null;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-3 flex justify-center px-48">
      <div className="max-w-md panel px-3 py-1 text-center">
        <p className="font-display text-sm tracking-[0.14em] text-fg">{title}</p>
        {mods.length > 0 && <p className="text-[11px] text-lcd">{mods.map((m) => MODIFIERS[m].label).join(" · ")}</p>}
      </div>
    </div>
  );
}

/** After the first reading: says where it went, without covering the bench. */
function NotebookNudge() {
  const on = useGame((s) => s.notebookNudge && s.phase === "play");
  const toggleNotebook = useGame((s) => s.toggleNotebook);
  if (!on) return null;
  return (
    <button
      type="button"
      onClick={toggleNotebook}
      className="pointer-events-auto absolute bottom-3 left-3 panel panel-lit px-3 py-2 text-left text-xs text-fg"
    >{t("Prima lettura segnata sul taccuino.")}<span className="ml-2 text-lcd">{t("Apri lo schema (T)")}</span>
    </button>
  );
}

function InspectBar() {
  const name = useGame((s) => s.bomb?.modules.find((m) => m.id === s.inspectId)?.name ?? "");
  const blurb = useGame((s) => {
    const mod = s.bomb?.modules.find((m) => m.id === s.inspectId);
    return mod ? MODULE_BLURB[mod.kind] : "";
  });
  const setInspect = useGame((s) => s.setInspect);
  if (!name) return null;
  return (
    <div className="pointer-events-auto absolute left-3 top-3 max-w-xs panel panel-hot p-2">
      <p className="text-[10px] tracking-[0.2em] text-lcd">{t("ISPEZIONE")}</p>
      <p className="font-display tracking-[0.14em] text-fg">{name}</p>
      <p className="mt-1 text-xs text-muted">{blurb}</p>
      <button type="button" onClick={() => setInspect(null)} className="mt-2 h-9 w-full rounded-sm border border-line text-xs text-fg">{t("Torna al banco (Esc)")}</button>
    </div>
  );
}

function BridgeMeter() {
  const phase = useGame((s) => s.phase);
  const bridge = useGame((s) => s.bridge);
  const hot = useGame((s) => s.bridgeHot);
  if (phase !== "play") return null;
  const pct = Math.round(Math.min(1, bridge) * 100);
  return (
    <div className="pointer-events-none absolute right-3 top-3 w-40 panel p-2">
      <p className="text-xs text-muted">{t("Ponte di scena")}</p>
      <div className="meter mt-1.5">
        <div className={`h-full ${hot || bridge > 0.5 ? "meter-hot" : ""}`} style={{ width: `${pct}%` }} />
      </div>
      <p className={`mt-1 text-[10px] tracking-widest ${hot ? "text-accent" : "text-muted"}`}>
        {hot ? t("IN SALITA") : t("TENUTO")} · {pct}%
      </p>
    </div>
  );
}

function TiltGauge() {
  const ratio = useGame((s) => {
    return s.tool === "maneggio" ? tiltRatio(s) : 0;
  });
  const tool = useGame((s) => s.tool);
  if (tool !== "maneggio" || ratio <= 0) return null;
  return (
    <div className="pointer-events-none absolute left-1/2 top-3 w-36 -translate-x-1/2 panel p-2">
      <p className="text-xs text-muted">{t("Grano di scena")}</p>
      <div className="meter mt-1.5">
        <div className={`h-full ${ratio > 0.75 ? "meter-hot" : ""}`} style={{ width: `${Math.round(ratio * 100)}%` }} />
      </div>
    </div>
  );
}

type DossierTab = "selezione" | "appunti" | "radio";

/**
 * The right-hand sheet, in three leaves so nothing needs scrolling for: what is selected and
 * what can be done to it, the player's own notes, and the radio.
 */
function Dossier() {
  const phase = useGame((s) => s.phase);
  const bomb = useGame((s) => s.bomb);
  const selectedId = useGame((s) => s.selectedId);
  const dispatch = useGame((s) => s.dispatch);
  const notes = useGame((s) => s.notes.length);
  const asked = useGame((s) => s.asked.length + s.hintsUsed);
  const [tab, setTab] = useState<DossierTab>("selezione");
  // Picking something on the bench brings its leaf forward.
  useEffect(() => setTab("selezione"), [selectedId]);
  if (phase === "boot" || !bomb) return null;
  const tabs: { id: DossierTab; label: string; count?: number }[] = [
    { id: "selezione", label: t("Selezione") },
    { id: "appunti", label: t("Appunti"), count: notes },
    { id: "radio", label: t("Radio"), count: asked },
  ];
  return (
    <aside className="pointer-events-auto side side-right flex w-80 shrink-0 flex-col">
      <GuideCard />
      <div className="flex shrink-0 border-b border-line" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`h-10 flex-1 border-b-2 font-display text-xs tracking-[0.16em] ${tab === t.id ? "border-accent text-fg" : "border-transparent text-muted"}`}
          >
            {t.label.toUpperCase()}
            {t.count ? <span className="ml-1 font-mono text-[10px] text-lcd">{t.count}</span> : null}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {tab === "selezione" && <Selection />}
        {tab === "appunti" && <Jottings />}
        {tab === "radio" && <Radio />}
      </div>
      {phase === "play" && (
        <button type="button" onClick={() => dispatch({ type: "abort" })} className="h-9 shrink-0 border-t border-line text-xs text-faint">{t("Abbandona la scena")}</button>
      )}
    </aside>
  );
}

/** The guided rehearsal, pinned above the sheet so that it never covers the bench. */
function GuideCard() {
  // The step is rebuilt on every read: compare it as text, or the store would re-render without end.
  const raw = useGame((s) => (s.guided ? JSON.stringify(guideStep(s, s.codePad)) : "null"));
  const step = JSON.parse(raw) as ReturnType<typeof guideStep>;
  if (!step) return null;
  return (
    <div className="shrink-0 border-b border-lcd bg-surface p-3" aria-live="polite">
      <div className="flex items-baseline justify-between">
        <p className="text-[10px] tracking-[0.2em] text-lcd">{t("PROVA GUIDATA")}</p>
        <p className="font-mono text-[10px] text-muted">
          {step.n} / {step.of}
        </p>
      </div>
      <div className="mt-1 h-0.5 bg-line">
        <div className="h-full bg-lcd transition-[width] duration-500" style={{ width: `${((step.n - 1) / step.of) * 100}%` }} />
      </div>
      <p className="mt-2 font-display tracking-[0.1em] text-fg">{step.title}</p>
      <p className="mt-1 text-sm leading-snug text-fg">{step.text}</p>
      <p className="mt-1.5 text-xs leading-snug text-muted">{step.why}</p>
      {[4, 5, 6, 8].includes(step.n) && <CodePad />}
    </div>
  );
}

/** Drawn over bench and sheets alike: a stopped clock is not a chance to study in peace. */
function PauseCurtain() {
  const paused = useGame((s) => s.paused);
  const setPaused = useGame((s) => s.setPaused);
  const toggleRegia = useGame((s) => s.toggleRegia);
  const dispatch = useGame((s) => s.dispatch);
  if (!paused) return null;
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center curtain" role="dialog" aria-modal="true" aria-label={t("Pausa")}>
      <div className="w-72 text-center">
        <p className="font-display text-5xl tracking-[0.2em] text-fg">{t("PAUSA")}</p>
        <p className="mt-2 text-sm text-muted">{t("Macchina ferma, banco coperto. Il conto riparte da dov'era.")}</p>
        <button type="button" autoFocus onClick={() => setPaused(false)} className="mt-6 h-12 w-full rounded-sm cta font-display text-lg tracking-[0.18em] text-fg">{t("RIPRENDI")}</button>
        <button type="button" onClick={toggleRegia} className="mt-2 h-10 w-full rounded-sm border border-line text-sm text-fg">{t("Suono, immagine e comandi")}</button>
        <button type="button" onClick={() => dispatch({ type: "abort" })} className="mt-2 h-10 w-full text-sm text-muted">{t("Abbandona la scena")}</button>
      </div>
    </div>
  );
}

function Heading({ children }: { children: ReactNode }) {
  return <p className="mb-1 mt-4 text-[10px] tracking-[0.2em] text-muted">{children}</p>;
}

/** What is selected, what the hand can do to it, and the index of everything else on the bench. */
function Selection() {
  const bomb = useGame((s) => s.bomb);
  const selectedId = useGame((s) => s.selectedId);
  const dispatch = useGame((s) => s.dispatch);
  const known = useGame((s) => s.knownWireIds);
  const cutIds = useGame((s) => s.cutIds);
  const marked = useGame((s) => s.markedIds);
  if (!bomb) return null;
  const wire = findWire(bomb, selectedId);
  const module = bomb.modules.find((m) => m.id === selectedId);
  const wireKnown = !!wire && known.includes(wire.id);
  const terminals = module?.terminals ?? (wire ? [] : bomb.chassisTerminals);
  return (
    <>
      <p className="font-display tracking-[0.14em] text-fg">{wire ? colorName(wire.color) : module ? module.name : t("Banco di scena")}</p>
      <p className="mt-1 text-sm text-muted">
        {wire
          ? wireKnown
            ? `${terminalLabel(wire.a)} → ${terminalLabel(wire.b)}`
            : t("Capi non ancora letti. Seguilo sul banco e sonda i due morsetti.")
          : module
            ? MODULE_BLURB[module.kind]
            : t("{0} Trascina per orbitare, rotella per lo zoom.", ARCHETYPES[bomb.archetype].blurb)}
      </p>
      <p className="mt-2 text-xs text-lcd">{fitLine(bomb, selectedId)}</p>
      {wire && <WireFacts id={wire.id} />}
      {module?.kind === "keypad" && <KeypadPad />}
      {module?.kind === "dial" && <DialPad />}
      {module?.kind === "receiver" && <ListenButton />}
      <div className="mt-3 grid grid-cols-2 gap-1">
        {module && (
          <button type="button" onClick={() => useGame.getState().setInspect(module.id)} className="col-span-2 h-9 rounded-sm border border-line text-xs text-fg">{t("Ispeziona da vicino")}</button>
        )}
        {terminals.map((terminal) => (
          <button
            key={terminal.id}
            type="button"
            onClick={() => dispatch({ type: "pointer-terminal", id: terminal.id })}
            className="h-9 rounded-sm border border-line px-2 text-left text-xs text-fg"
          >{t("Morsetto {0}", terminal.label)}</button>
        ))}
        {wire && (
          <>
            <button
              type="button"
              onClick={() => {
                dispatch({ type: "tool", tool: "tronchese" });
                dispatch({ type: "pointer-wire", id: wire.id });
              }}
              className="h-9 rounded-sm border border-accent text-xs text-fg"
            >{t("Taglia questo filo")}</button>
            <button
              type="button"
              onClick={() => {
                dispatch({ type: "tool", tool: "nastro" });
                dispatch({ type: "pointer-wire", id: wire.id });
              }}
              className="h-9 rounded-sm border border-line text-xs text-muted"
            >
              {marked.includes(wire.id) ? t("Togli il nastro") : t("Metti il nastro")}
            </button>
          </>
        )}
        {!wire && !module && (
          <button
            type="button"
            onClick={() => {
              dispatch({ type: "tool", tool: "cacciavite" });
              dispatch({ type: "pointer-latch" });
            }}
            className="col-span-2 h-9 rounded-sm border border-line text-xs text-muted"
          >{t("Cacciavite sulle chiusure")}</button>
        )}
        {module?.kind === "tilt" && (
          <button
            type="button"
            onClick={() => {
              dispatch({ type: "tool", tool: "brugola" });
              dispatch({ type: "pointer-tilt" });
            }}
            className="col-span-2 h-9 rounded-sm border border-line text-xs text-muted"
          >{t("Brugola sulla vite di blocco")}</button>
        )}
      </div>

      <Heading>{t("FILI · {0} letti su {1}", known.length, bomb.wires.length)}</Heading>
      <div className="grid grid-cols-3 gap-1">
        {bomb.wires.map((item) => {
          const cut = cutIds.includes(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => dispatch({ type: "select", id: item.id })}
              title={known.includes(item.id) ? `${terminalLabel(item.a)} → ${terminalLabel(item.b)}` : t("Non ancora misurato")}
              className={`flex h-8 items-center gap-1 rounded-sm border px-1.5 text-left text-xs ${selectedId === item.id ? "border-accent text-fg" : "border-line text-muted"} ${cut ? "line-through opacity-60" : ""}`}
              style={{ borderLeftColor: colorHex(item.color), borderLeftWidth: 3 }}
            >
              <span className="min-w-0 flex-1 truncate">{colorName(item.color)}</span>
              {marked.includes(item.id) && <span className="size-1.5 shrink-0 rounded-full bg-lcd" />}
              <span className={`shrink-0 font-mono text-[10px] ${known.includes(item.id) ? "text-ok" : "text-faint"}`}>{known.includes(item.id) ? "✓" : "?"}</span>
            </button>
          );
        })}
      </div>

      <Heading>{t("MODULI")}</Heading>
      <div className="grid grid-cols-2 gap-1">
        <button
          type="button"
          onClick={() => dispatch({ type: "select", id: "chassis" })}
          className={`h-8 truncate rounded-sm border px-2 text-left text-xs ${!wire && !module ? "border-accent text-fg" : "border-line text-muted"}`}
        >{t("Banco e chiusure")}</button>
        {bomb.modules.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => dispatch({ type: "select", id: item.id })}
            className={`h-8 truncate rounded-sm border px-2 text-left text-xs ${selectedId === item.id ? "border-accent text-fg" : "border-line text-muted"}`}
          >
            {item.name}
          </button>
        ))}
      </div>
    </>
  );
}

/** The player's own leaf: the schematic, the four digit boxes, and what the meter has said so far. */
function Jottings() {
  const notebook = useGame((s) => s.notebook);
  const toggleNotebook = useGame((s) => s.toggleNotebook);
  return (
    <>
      <button type="button" onClick={toggleNotebook} className="h-10 w-full rounded-sm border border-line text-xs text-fg">
        {notebook ? t("Chiudi il taccuino (T)") : t("Apri il taccuino: schema del circuito (T)")}
      </button>
      <CodePad />
      <Notes />
    </>
  );
}

function WireFacts({ id }: { id: string }) {
  const known = useGame((s) => s.knownWireIds.includes(id));
  const cut = useGame((s) => s.cutIds.includes(id));
  const marked = useGame((s) => s.markedIds.includes(id));
  const bomb = useGame((s) => s.bomb);
  // Selected one by one: a selector that builds a fresh object makes zustand re-render forever.
  const cutIds = useGame((s) => s.cutIds);
  const jumpers = useGame((s) => s.jumpers);
  const codeUnlocked = useGame((s) => s.codeUnlocked);
  const capDumped = useGame((s) => s.capDumped);
  const view: NetView = { cutIds, jumpers, codeUnlocked, capDumped };
  const wire = bomb?.wires.find((w) => w.id === id);
  if (!wire || !bomb) return null;
  return (
    <div className="mt-3 border border-line p-2 text-sm">
      <p className="flex items-center gap-2 text-fg">
        <span className="inline-block size-3 rounded-sm" style={{ background: colorHex(wire.color) }} />
        {cut ? t("Tagliato") : t("Integro")}
        {wire.diode ? t(" · perla") : ""}
        {marked ? t(" · nastro") : ""}
      </p>
      <p className="mt-1 text-muted">
        {known ? wireSeat(bomb, view, wire.id) : t("Non misurato. Due sonde agli estremi di questo tratto, non agli estremi del percorso.")}
      </p>
    </div>
  );
}

function KeypadPad() {
  const entry = useGame((s) => s.keypad);
  const unlocked = useGame((s) => s.codeUnlocked);
  const dispatch = useGame((s) => s.dispatch);
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "C", "0", "OK"];
  return (
    <div className="mt-3">
      <p className="lcd-readout text-xl">{unlocked ? t("APERTO") : entry.padEnd(4, "·")}</p>
      <div className="mt-2 grid grid-cols-3 gap-1">
        {keys.map((key) => (
          <button
            key={key}
            type="button"
            disabled={unlocked}
            onClick={() => dispatch({ type: "keypad", key })}
            className="h-11 rounded-sm border border-line bg-surface text-sm text-fg"
          >
            {key === "C" ? t("Canc") : key}
          </button>
        ))}
      </div>
    </div>
  );
}

function DialPad() {
  const digits = useGame((s) => s.dialDigits);
  const dispatch = useGame((s) => s.dispatch);
  return (
    <div className="mt-3 flex gap-2">
      {digits.map((n, i) => (
        <div key={i} className="flex flex-1 flex-col gap-1">
          <button type="button" className="h-11 border border-line text-fg" onClick={() => dispatch({ type: "dial", index: i as 0 | 1 | 2, dir: 1 })}>
            +
          </button>
          <p className="lcd-readout text-center text-xl">{n}</p>
          <button type="button" className="h-11 border border-line text-fg" onClick={() => dispatch({ type: "dial", index: i as 0 | 1 | 2, dir: -1 })}>
            −
          </button>
        </div>
      ))}
    </div>
  );
}

function ListenButton() {
  const left = useGame((s) => s.listenLeft);
  const dispatch = useGame((s) => s.dispatch);
  return (
    <button
      type="button"
      onClick={() => {
        dispatch({ type: "tool", tool: "stetoscopio" });
        dispatch({ type: "listen" });
      }}
      className="mt-3 h-11 w-full rounded-sm cta text-sm text-fg"
    >
      {left > 0 ? t("In ascolto: conta i battiti…") : t("Stetoscopio sull'antenna")}
    </button>
  );
}

const PAD_HINT = localized(["UV", "lampi", "battiti", "fili"]);

/**
 * The accomplice on the radio, with the builder's drawings in front of them. Facts about the
 * scene for a few seconds each; the prompter's line, which says what to do, costs more.
 */
function Radio() {
  const dispatch = useGame((s) => s.dispatch);
  const bomb = useGame((s) => s.bomb);
  const asked = useGame((s) => s.asked);
  const hints = useGame((s) => s.hintsUsed);
  const phase = useGame((s) => s.phase);
  const dead = useGame((s) => s.mods.includes("suggeritore-muto"));
  const free = useGame((s) => s.mode !== "ripresa");
  const freeHint = useGame((s) => s.mods.includes("suggeritore-gratis"));
  // Changes with the antenna and the rules, not with the clock.
  const cost = useGame((s) => radioCost(s));
  const antenna = useGame((s) => antennaLive(s) && s.mode === "ripresa");
  if (!bomb) return null;
  if (phase !== "play") return <p className="text-xs text-faint">{t("La scena è chiusa: la radio tace.")}</p>;
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <p className="font-display text-xs tracking-widest text-lcd">{t("RADIO · REGIA")}</p>
        <p className="text-[10px] text-faint">{dead ? t("solo fruscio") : free ? t("in prova non costa") : t("−{0} s a domanda", cost)}</p>
      </div>
      {antenna && !dead && <p className="mt-1 text-[11px] text-accent">{t("L'antenna è in ascolto: ogni chiamata la sveglia.")}</p>}
      <div className="mt-2 flex flex-col gap-1">
        {RADIO_ASKS.map((q) => {
          const done = asked.includes(q.id);
          return (
            <div key={q.id}>
              <button
                type="button"
                disabled={dead}
                onClick={() => dispatch({ type: "radio", ask: q.id })}
                className={`h-8 w-full rounded-sm border px-2 text-left text-xs ${done ? "border-line text-muted" : "border-line text-fg"} disabled:text-faint`}
              >
                {q.label}
              </button>
              {done && <p className="border-l border-lcd px-2 py-1 font-serif text-xs italic text-lcd">{t("«{0}»", radioAnswer(bomb, q.id))}</p>}
            </div>
          );
        })}
      </div>
      <button
        type="button"
        disabled={dead || hints >= 4}
        onClick={() => dispatch({ type: "hint" })}
        className="mt-2 h-9 w-full rounded-sm border border-lcd text-xs text-lcd disabled:border-line disabled:text-faint"
      >{t("E adesso che faccio?")} {free || freeHint ? "" : "(−18 s)"}</button>
    </div>
  );
}

/** Four boxes to jot the digits as you find them. Yours to fill: nothing here is checked. */
function CodePad() {
  const pad = useGame((s) => s.codePad);
  const setPad = useGame((s) => s.setPad);
  const keypad = useGame((s) => !!s.bomb?.gates.keypad && !s.codeUnlocked);
  if (!keypad) return null;
  return (
    <div className="mt-3 border border-line p-2">
      <p className="text-[10px] tracking-[0.2em] text-lcd">{t("TACCUINO DEL CODICE")}</p>
      <div className="mt-1 grid grid-cols-4 gap-1">
        {pad.map((value, i) => (
          <label key={i} className="block text-center text-[10px] text-muted">
            <input
              value={value}
              onChange={(e) => setPad(i, e.target.value)}
              inputMode="numeric"
              aria-label={t("Cifra {0} ({1})", i + 1, PAD_HINT[i]!)}
              className="lcd-readout h-11 w-full border border-line bg-bg text-center text-xl outline-none focus:border-accent"
            />
            {PAD_HINT[i]}
          </label>
        ))}
      </div>
    </div>
  );
}

function Notes() {
  const notes = useGame((s) => s.notes);
  if (!notes.length) return <p className="mt-3 text-xs text-faint">{t("Gli appunti compaiono qui: le letture del multimetro e i suggerimenti. Le cifre le annoti tu, nel taccuino.")}</p>;
  return (
    <ul className="mt-3 space-y-1 text-xs text-muted">
      {notes.map((n) => (
        <li key={n} className="border-l border-lcd pl-2">
          {n}
        </li>
      ))}
    </ul>
  );
}

const TONE = { bad: "text-accent", good: "text-ok", warn: "text-lcd", info: "text-muted" } as const;

/** The latest line, with the one before it fading out beside; a click unrolls the whole register. */
function LogBar() {
  const log = useGame((s) => s.log);
  const phase = useGame((s) => s.phase);
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [phase]);
  const last = log.at(-1);
  const before = log.at(-2);
  return (
    <div className="relative z-20 shrink-0">
      {open && (
        <ol className="absolute inset-x-0 bottom-full max-h-[50vh] space-y-1 overflow-y-auto border-t border-line bg-bg px-4 py-3 text-sm" aria-label={t("Registro di scena")}>
          {[...log].reverse().map((line) => (
            <li key={line.id} className={TONE[line.tone]}>
              {line.text}
            </li>
          ))}
        </ol>
      )}
      <button
        type="button"
        disabled={!log.length}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        title={open ? t("Chiudi il registro") : t("Apri il registro di scena")}
        className="flex h-12 w-full items-center gap-6 border-t border-line bg-bg px-4 text-left text-sm leading-tight"
      >
        {last ? <span className={`line-clamp-2 min-w-0 flex-1 ${TONE[last.tone]}`}>{last.text}</span> : <span className="text-faint">{t("Il registro di scena è vuoto.")}</span>}
        {before && !open && <span className="hidden w-1/4 shrink-0 truncate text-faint xl:block">{before.text}</span>}
      </button>
    </div>
  );
}

function Boot() {
  const dispatch = useGame((s) => s.dispatch);
  const toggleArchive = useGame((s) => s.toggleArchive);
  // A shared link opens on the scene it carries, ready to shoot.
  const [dare] = useState(() => parseChallenge(location.search));
  const [seed, setSeed] = useState(() => dare?.seed ?? randomSeed());
  const [difficulty, setDifficulty] = useState<Difficulty>(dare?.difficulty ?? "caratterista");
  const [mode, setMode] = useState<Mode>("ripresa");
  const openPanel = useGame((s) => s.openPanel);
  const performer = useGame((s) => profileName(activeProfile(s.save)));
  const toggleFilm = useGame((s) => s.toggleFilm);
  const filmDone = useGame((s) => filmProgress(activeProfile(s.save).runs).filter((p) => p.done).length);
  const daily = dailySeed(new Date());
  const [rules, setRules] = useState<Modifier[]>(dare?.mods ?? []);
  const bonus = modBonus(rules);
  const bestChain = useGame((s) => chainResults(activeProfile(s.save).runs)[0]?.scenes ?? 0);

  const startGuided = useGame((s) => s.startGuided);
  const novice = useGame((s) => !activeProfile(s.save).runs.some((r) => r.outcome === "safe"));
  const start = () => {
    // Taken up: a reload should not throw the same dare again.
    if (dare) history.replaceState(null, "", location.pathname);
    dispatch({ type: "start", seed, difficulty, mode, mods: rules });
  };

  return (
    <div className="lobby absolute inset-0 grid grid-cols-[25rem_1fr_25rem] items-center gap-6 px-8 py-4 short:px-5 short:py-2">
      <div className="pointer-events-auto max-h-full overflow-y-auto">
        <p className="text-xs tracking-[0.28em] text-lcd">{t("PROTOCOLLO DI SCENA")}</p>
        <h1 className="poster-title font-display">
          ULTIMO
          <br />
          TAGLIO
        </h1>
        <p className="mt-3 text-sm leading-snug text-fg/80 short:mt-1.5">{t("Un ordigno da film, diverso a ogni seme. Si orbita, si apre, si misura, si taglia. Nessun colore è una regola.")}</p>
        <nav className="mt-5 short:mt-2">
          <Choice
            title={t("PROVA GUIDATA")}
            text={t("Un ordigno facile, senza orologio, spiegato un passo alla volta.")}
            aside={novice ? <span className="rounded-sm bg-lcd px-2 py-0.5 font-display text-xs tracking-[0.1em] text-bg">{t("INIZIA QUI")}</span> : null}
            lit={novice}
            onClick={startGuided}
          />
          <Choice title={t("IL FILM")} text={t("Dodici scene in tre atti, ognuna con la sua regola.")} aside={<span className="lcd-readout text-sm">{filmDone} / 12</span>} onClick={toggleFilm} />
          <Choice
            title={t("PIANO SEQUENZA")}
            text={t("Una scena dopo l'altra, senza stacchi: sempre più difficili, sempre più corte. Il tempo che avanzi ti segue.")}
            aside={<span className="lcd-readout text-sm">{bestChain ? `record ${bestChain}` : "—"}</span>}
            onClick={() => {
              const chain = firstLink(randomSeed());
              dispatch({ type: "start", seed: chainSeed(chain.id, 0), difficulty: chainDifficulty(0), mode: "ripresa", chain });
            }}
          />
          <Choice title={t("Scena del giorno · {0}", daily).toUpperCase()} onClick={() => dispatch({ type: "start", seed: daily, difficulty: "caratterista", mode: "ripresa" })} />
        </nav>
        <div className="mt-3 flex items-center gap-5 text-sm short:mt-1">
          <button type="button" onClick={() => openPanel("carriera")} className="link h-9">{t("Registro e statistiche")}</button>
          <button type="button" onClick={toggleArchive} className="link h-9">{t("Archivio di scena")}</button>
        </div>
      </div>
      <p className="pointer-events-none self-end pb-1 text-center text-xs leading-snug text-muted/80">{disclaimer()}</p>
      <section className="panel pointer-events-auto max-h-full overflow-y-auto p-5 short:p-3">
        <div className="mb-3 flex items-center justify-between gap-2 border-b border-line pb-3 short:mb-2 short:pb-2">
          <p className="min-w-0 truncate text-sm text-muted">
            {t("Interprete:")} <span className="text-fg">{performer}</span>
          </p>
          <button type="button" onClick={() => openPanel("camerino")} className="link shrink-0 text-xs">{t("Cambia interprete")}</button>
        </div>
      {dare ? (
        <p className="mb-2 rounded-sm border border-lcd px-3 py-2 text-sm text-fg">
          <span className="font-display tracking-[0.12em] text-lcd">{t("SFIDA RICEVUTA.")}</span>{" "}{t("La scena del link è già pronta qui sotto: stesso ordigno, stesse regole.")}</p>
      ) : null}
      <p className="text-[10px] tracking-[0.2em] text-muted">{t("SCENA LIBERA")}</p>
      <div className="mt-1 grid grid-cols-3 gap-1">
        {(Object.keys(DIFFICULTY_COPY) as Difficulty[]).map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={difficulty === id}
            onClick={() => setDifficulty(id)}
            className={`flex h-14 short:h-12 flex-col items-center justify-center rounded-sm border px-1 leading-tight ${difficulty === id ? "border-accent bg-surface" : "border-line"}`}
          >
            <span className="font-display tracking-wide text-fg">{DIFFICULTY_COPY[id]!.label}</span>
            <span className="lcd-readout text-sm">{formatClock(TUNING[id].seconds).replace(/^0/, "")}</span>
          </button>
        ))}
      </div>
      <p className="mt-1 min-h-10 text-sm text-muted">{DIFFICULTY_COPY[difficulty]!.text}</p>
      <div className="mt-2 grid grid-cols-[auto_auto_minmax(0,1fr)] items-end gap-1">
        <button
          type="button"
          aria-pressed={mode === "ripresa"}
          onClick={() => setMode("ripresa")}
          className={`h-10 rounded-sm border px-3 text-sm ${mode === "ripresa" ? "border-accent text-fg" : "border-line text-muted"}`}
        >{t("Ripresa")}</button>
        <button
          type="button"
          aria-pressed={mode === "prova"}
          onClick={() => setMode("prova")}
          title={t("Prova generale: il tempo non scorre")}
          className={`h-10 rounded-sm border px-3 text-sm ${mode === "prova" ? "border-accent text-fg" : "border-line text-muted"}`}
        >{t("Prova")}</button>
        <label className="flex h-10 min-w-0 items-center gap-1 border border-line bg-bg pl-2 text-xs text-muted">{t("Seme")}<input
            value={seed}
            onChange={(e) => setSeed(e.target.value.toUpperCase())}
            className="h-full min-w-0 flex-1 bg-transparent px-1 font-mono text-sm text-fg outline-none"
            maxLength={12}
            spellCheck={false}
          />
          <button type="button" onClick={() => setSeed(randomSeed())} className="h-full border-l border-line px-2 text-xs text-muted">{t("Nuovo")}</button>
        </label>
      </div>
      <div className="mt-3 flex items-baseline justify-between">
        <p className="text-[10px] tracking-[0.2em] text-muted">{t("REGOLE IN PIÙ · FACOLTATIVE")}</p>
        <p className={`font-mono text-xs ${bonus > 0 ? "text-ok" : bonus < 0 ? "text-accent" : "text-faint"}`}>
          {t("punteggio")} {bonus > 0 ? "+" : bonus < 0 ? "−" : ""}
          {Math.abs(bonus)}%
        </p>
      </div>
      <div className="mt-1 grid grid-cols-2 gap-1">
        {(Object.keys(MODIFIERS) as Modifier[]).map((id) => {
          const on = rules.includes(id);
          return (
            <button
              key={id}
              type="button"
              title={MODIFIERS[id].text}
              aria-pressed={on}
              onClick={() => setRules(toggleMod(rules, id))}
              className={`flex h-8 short:h-7 items-center justify-between gap-1 rounded-sm border px-2 text-left text-xs ${on ? "border-accent bg-surface text-fg" : "border-line text-muted"}`}
            >
              <span className="truncate">{MODIFIERS[id].label}</span>
              <span className={`shrink-0 font-mono text-[10px] ${MODIFIERS[id].bonus < 0 ? "text-accent" : "text-ok"}`}>
                {MODIFIERS[id].bonus > 0 ? "+" : "−"}
                {Math.abs(MODIFIERS[id].bonus)}
              </span>
            </button>
          );
        })}
      </div>
      {rules.length > 0 && <p className="mt-1 text-xs text-lcd">{rules.map((m) => MODIFIERS[m].text).join(" ")}</p>}
      <button
        type="button"
        onClick={start}
        className="mt-4 short:mt-2 h-14 short:h-11 w-full rounded-sm cta font-display text-xl tracking-[0.18em] text-fg"
      >{t("AZIONE")}</button>
      </section>
    </div>
  );
}

/** A line of the poster's menu. */
function Choice({ title, text, aside, lit, onClick }: { title: string; text?: string; aside?: ReactNode; lit?: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={`choice ${lit ? "choice-lit" : ""}`}>
      <span className="min-w-0 flex-1">
        <span className="block font-display text-lg leading-tight tracking-[0.14em] text-fg">{title}</span>
        {text && <span className="block text-[13px] leading-snug text-muted">{text}</span>}
      </span>
      {aside && <span className="shrink-0">{aside}</span>}
      <ChevronRight className="choice-arrow size-4 shrink-0" />
    </button>
  );
}

function EndCard() {
  const phase = useGame((s) => s.phase);
  const reason = useGame((s) => s.endReason);
  const seed = useGame((s) => s.seed);
  const difficulty = useGame((s) => s.difficulty);
  const mode = useGame((s) => s.mode);
  const seconds = useGame((s) => s.secondsLeft);
  const dispatch = useGame((s) => s.dispatch);
  const run = useGame((s) => s.lastRun);
  const newAwards = useGame((s) => s.newAwards);
  const openPanel = useGame((s) => s.openPanel);
  const mods = useGame((s) => s.mods);
  const campaign = useGame((s) => s.campaign);
  const cause = useGame((s) => s.endCause);
  const toggleFilm = useGame((s) => s.toggleFilm);
  const guided = useGame((s) => s.guided);
  const startGuided = useGame((s) => s.startGuided);
  const chain = useGame((s) => s.chain);
  // Select the register itself and derive from it: a selector that builds a new object every read loops forever.
  const runs = useGame((s) => activeProfile(s.save).runs);
  const chainSoFar = useMemo(() => (chain ? chainResults(runs).find((c) => c.id === chain.id) : undefined), [runs, chain]);
  const ok = phase === "safe";
  const link = chain && ok ? nextLink(chain, seconds) : null;
  const scene = sceneById(campaign);
  const next = scene && ok ? nextScene(scene.id) : undefined;
  return (
    <section className={`sheet pointer-events-auto w-full max-w-md p-5 ${ok ? "end-safe" : "end-boom"}`}>
      <p className={`font-display text-4xl tracking-[0.08em] ${ok ? "text-ok" : "text-accent"}`}>{ok ? t("DISINNESCATO") : t("FINE RULLO")}</p>
      <p className="mt-2 text-sm text-muted">{reason}</p>
      {scene && (
        <blockquote className="mt-3 border-l-2 border-accent pl-3 text-sm text-fg">
          <p className="text-[10px] tracking-[0.2em] text-muted">{t("IL REGISTA")}</p>
          <p>{t("«{0}»", ok ? scene.wrap : stopLine(cause ?? "altro"))}</p>
          {ok && run && <p className="mt-1 text-xs text-lcd">{t("{0} ciak su 3", ciakOf(run.grade))}</p>}
        </blockquote>
      )}
      {chain && (
        <div className="mt-3 border-l-2 border-lcd pl-3 text-sm text-fg">
          <p className="text-[10px] tracking-[0.2em] text-muted">{t("PIANO SEQUENZA")}</p>
          {ok && link ? (
            <p>{t("Scena {0} in macchina. Nessuno stacco: la prossima è da {1}{2}", chain.index + 1, DIFFICULTY_COPY[chainDifficulty(link.index)]!.label.toLowerCase(), link.carry ? t(", e ti porti dietro {0} secondi.", link.carry) : ".")}</p>
          ) : (
            <p>{t("Stacco. Il piano sequenza si chiude a {0} {1}{2}", chainSoFar?.scenes ?? 0, chainSoFar?.scenes === 1 ? t("scena") : t("scene"), chainSoFar?.score ? t(", {0} punti.", chainSoFar.score.toLocaleString(locale())) : ".")}</p>
          )}
        </div>
      )}
      {run && ok && (
        <div className="mt-3 flex items-end justify-between gap-3 border-y border-line py-2">
          <div>
            <p className="text-[10px] tracking-[0.18em] text-muted">{t("VOTO DELLA CRITICA")}</p>
            <p className="font-display text-xl tracking-wide text-ok">{GRADES[run.grade].label}</p>
          </div>
          {mode === "ripresa" && (
            <div className="text-right">
              <p className="text-[10px] tracking-[0.18em] text-muted">{t("PUNTEGGIO")}</p>
              <p className="lcd-readout text-2xl">{run.score.toLocaleString(locale())}</p>
            </div>
          )}
        </div>
      )}
      {run && (
        <p className="mt-2 text-xs text-muted">{t("{0} misure · {1} suggerimenti · {2} errori · {3} s persi in penalità", run.probes, run.hints, run.mistakes, run.lost)}</p>
      )}
      {newAwards.map((id) => {
        const award = AWARDS.find((a) => a.id === id);
        return award ? (
          <p key={id} className="mt-2 rounded-sm border border-ok px-2 py-1 text-sm text-ok">
            {t("Premio:")} {award.title}
          </p>
        ) : null;
      })}
      <p className="mt-2 font-mono text-sm text-lcd">
        {seed} · {ok ? formatClock(seconds) : "00:00"} · {mode === "prova" ? t("prova") : t("ripresa")}
      </p>
      {guided && ok && <p className="mt-3 border-l-2 border-lcd pl-3 text-sm text-fg">{t("È tutto qui: sicura, apertura, codice, misura, taglio. Il film comincia con una scena come questa, ma con l'orologio acceso.")}</p>}
      {run && !guided && <ShareButton run={run} />}
      <div className="mt-4 flex gap-2">
        {guided ? (
          <>
            <button type="button" className={`h-11 flex-1 rounded-sm text-sm text-fg ${ok ? "border border-line" : "cta"}`} onClick={startGuided}>{t("Rifai la prova")}</button>
            <button
              type="button"
              className={`h-11 flex-1 rounded-sm text-sm text-fg ${ok ? "cta" : "border border-line"}`}
              onClick={() => {
                dispatch({ type: "abort" });
                toggleFilm();
              }}
            >{t("Vai al film")}</button>
          </>
        ) : chain ? (
          <button
            type="button"
            className="h-11 flex-1 rounded-sm cta text-sm text-fg"
            onClick={() => {
              const go = link ?? firstLink(randomSeed());
              dispatch({ type: "start", seed: chainSeed(go.id, go.index), difficulty: chainDifficulty(go.index), mode: "ripresa", chain: go });
            }}
          >
            {link ? t("Prossima scena, senza stacco") : t("Nuovo piano sequenza")}
          </button>
        ) : (
          <button
            type="button"
            className="h-11 flex-1 rounded-sm cta text-sm text-fg"
            onClick={() => dispatch({ type: "start", seed, difficulty, mode, mods, campaign: campaign ?? undefined })}
          >
            {scene ? t("Rigira la scena") : t("Stesso seme")}
          </button>
        )}
        {guided || chain ? null : scene ? (
          <button
            type="button"
            className="h-11 flex-1 rounded-sm border border-line text-sm text-fg"
            onClick={() =>
              next
                ? dispatch({ type: "start", seed: next.seed, difficulty: next.difficulty, mode: "ripresa", mods: next.mods, campaign: next.id })
                : toggleFilm()
            }
          >
            {next ? t("Scena successiva") : t("Torna al film")}
          </button>
        ) : (
          <button
            type="button"
            className="h-11 flex-1 rounded-sm border border-line text-sm text-fg"
            onClick={() => dispatch({ type: "start", seed: randomSeed(), difficulty, mode, mods })}
          >{t("Nuova scena")}</button>
        )}
      </div>
      <div className="mt-2 flex gap-2">
        <button type="button" className="h-11 flex-1 text-sm text-lcd" onClick={() => openPanel("partita")}>{t("Titoli di coda")}</button>
        <button type="button" className="h-11 flex-1 text-sm text-muted" onClick={() => dispatch({ type: "abort" })}>{t("Torna in sala prova")}</button>
      </div>
    </section>
  );
}

function Archive() {
  const toggleArchive = useGame((s) => s.toggleArchive);
  const bomb = useGame((s) => s.bomb);
  const [id, setId] = useState(ARTICLES[0]!.id);
  const article = ARTICLES.find((item) => item.id === id) ?? ARTICLES[0]!;
  useEffect(() => {
    markRead(article.id);
  }, [article.id]);

  return (
    <div className="fixed inset-0 z-40 flex items-stretch justify-center scrim p-6" role="dialog" aria-modal="true" aria-label={t("Archivio di scena")}>
      <div className="flex h-full w-full max-w-5xl flex-col overflow-hidden sheet md:flex-row">
        <nav className="flex gap-1 overflow-x-auto border-b border-line p-2 md:w-64 md:flex-col md:overflow-y-auto md:border-r md:border-b-0">
          {bomb && (
            <button type="button" onClick={() => setId("questa")} className={`h-11 shrink-0 rounded-sm px-3 text-left text-sm ${id === "questa" ? "bg-surface text-fg" : "text-muted"}`}>{t("Questa sequenza")}</button>
          )}
          {ARTICLES.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setId(item.id)}
              className={`h-11 shrink-0 rounded-sm px-3 text-left text-sm ${id === item.id ? "bg-surface text-fg" : "text-muted"}`}
            >
              {item.title}
            </button>
          ))}
        </nav>
        <article className="min-h-0 flex-1 overflow-y-auto p-4 md:p-6">
          <div className="mb-4 flex items-start justify-between">
            <p className="text-xs tracking-[0.2em] text-lcd">{t("ARCHIVIO DI SCENA")}</p>
            <button type="button" className="grid size-11 place-items-center text-muted" onClick={toggleArchive} aria-label={t("Chiudi archivio")}>
              <X className="size-4" />
            </button>
          </div>
          {id === "questa" && bomb ? <Sequence /> : <ArticleView id={article.id} />}
        </article>
      </div>
    </div>
  );
}

function ArticleView({ id }: { id: string }) {
  const article = ARTICLES.find((item) => item.id === id) ?? ARTICLES[0]!;
  return (
    <>
      <p className="text-xs tracking-[0.18em] text-lcd">{article.kicker}</p>
      <h2 className="font-display text-3xl tracking-wide text-fg">{article.title}</h2>
      <div className="mt-3 space-y-3 text-sm text-muted">
        {article.body.map((para) => (
          <p key={para}>{para}</p>
        ))}
      </div>
      <p className="mt-6 text-xs text-faint">{disclaimer()}</p>
    </>
  );
}

function Sequence() {
  const bomb = useGame((s) => s.bomb);
  const known = useGame((s) => s.knownWireIds);
  const marked = useGame((s) => s.markedIds);
  const notes = useGame((s) => s.notes);
  const progress = useGame((s) =>
    s.bomb
      ? `${s.phase}|${s.pressureShunted}|${s.lidOpen}|${s.tiltLocked}|${s.capDumped}|${s.codeUnlocked}|${s.dialMatched}`
      : "",
  );
  const list = progress ? stages(useGame.getState()) : [];
  if (!bomb) return null;
  return (
    <>
      <p className="text-xs tracking-[0.18em] text-lcd">{t("SEQUENZA")}</p>
      <h2 className="font-display text-3xl text-fg">{bomb.title}</h2>
      <p className="mt-1 text-sm text-muted">{t("Seme {0}. {1}", bomb.seed, ARCHETYPES[bomb.archetype].blurb)}</p>
      <ul className="mt-4 space-y-1 text-sm">
        {list.map((stage) => (
          <li key={stage.id} className={stage.done ? "text-ok" : "text-muted"}>
            {stage.done ? t("Fatto") : stage.optional ? t("Opzionale") : t("Aperto")} — {stage.label}
          </li>
        ))}
      </ul>
      <h3 className="mt-5 font-display tracking-wide text-fg">{t("Tratti")}</h3>
      <ul className="mt-2 space-y-1 text-sm text-muted">
        {bomb.wires.map((wire) => (
          <li key={wire.id}>
            {colorName(wire.color)}:{" "}
            {known.includes(wire.id) ? `${terminalLabel(wire.a)} → ${terminalLabel(wire.b)}` : t("non misurato")}
            {wire.diode ? t(" · perla") : ""}
            {marked.includes(wire.id) ? t(" · nastro") : ""}
          </li>
        ))}
      </ul>
      <h3 className="mt-5 font-display tracking-wide text-fg">{t("Appunti")}</h3>
      <ul className="mt-2 space-y-1 text-sm text-muted">
        {notes.length === 0 && <li>{t("Ancora niente. UV, multimetro, decodifica.")}</li>}
        {notes.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
      <p className="mt-6 text-xs text-faint">{disclaimer()}</p>
    </>
  );
}

function IconButton({ children, label, onClick }: { children: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className="grid size-10 place-items-center rounded-sm border border-line text-fg hover:border-muted">
      {children}
    </button>
  );
}

function RailButton({
  children,
  label,
  onClick,
  active,
  disabled,
}: {
  children: React.ReactNode;
  label: string;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={`grid h-9 w-full place-items-center rounded-sm border text-fg short:h-7 disabled:opacity-40 ${active ? "lamp-on" : "border-line text-muted"}`}
    >
      {children}
    </button>
  );
}
