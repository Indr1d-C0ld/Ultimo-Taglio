import { meter } from "../autoQuality";
import { localized, t } from "../i18n";
import { X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { KIT } from "../kit";
import type { Quality, Settings } from "../settings";
import { useGame } from "../store";

const FADERS: { id: "master" | "sfx" | "ambience" | "score" | "voice"; label: string }[] = localized([
  { id: "master", label: "Generale" },
  { id: "sfx", label: "Effetti" },
  { id: "ambience", label: "Ambiente del set" },
  { id: "score", label: "Colonna sonora" },
  { id: "voice", label: "Voce alla radio" },
], ["label"]);

const QUALITY: { id: Quality; label: string; note: string }[] = localized([
  { id: "alta", label: "Alta", note: "Risoluzione piena dello schermo e ombre nitide." },
  { id: "media", label: "Media", note: "Ombre più morbide, meno pixel sugli schermi densi." },
  { id: "bassa", label: "Bassa", note: "Per le schede integrate: immagine più tenera, molto più leggera." },
], ["label", "note"]);

const COMMANDS: [string, string][] = localized([
  ["Trascina", "Orbita intorno al banco"],
  ["Rotella", "Zoom"],
  ["Tasto destro", "Sposta l'inquadratura; con il maneggio in mano, orbita"],
  ["Doppio clic", "Ispeziona un modulo da vicino"],
  ["Q", "Torna all'attrezzo di prima"],
  ["T", "Taccuino: schema del circuito"],
  ["U  X  E", "Lampada UV, raggi, vista esplosa"],
  ["F  R", "Inquadra la selezione, camera a casa"],
  ["0–9  Invio", "Tastierino dell'ordigno"],
  ["P", "Pausa"],
  ["Esc", "Chiudi, torna al banco, apri l'archivio"],
]);

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="inline-block min-w-5 rounded-sm border border-line bg-bg px-1 text-center font-mono text-[10px] leading-4 text-muted">{children}</kbd>;
}

/** Two letters each, in the header: whoever cannot read the page has to be able to find it. */
export function LangSwitch() {
  const now = useGame((s) => s.lang);
  const choose = useGame((s) => s.chooseLang);
  return (
    <div className="flex h-10 overflow-hidden rounded-sm border border-line" role="group" aria-label="Lingua / Language">
      {(["it", "en"] as const).map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          aria-pressed={now === l}
          title={l === "it" ? "Italiano" : "English"}
          onClick={() => choose(l)}
          className={`w-9 font-mono text-xs ${now === l ? "bg-surface text-fg" : "text-faint hover:text-fg"}`}
        >
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

export function Regia() {
  const open = useGame((s) => s.regia);
  const toggle = useGame((s) => s.toggleRegia);
  const settings = useGame((s) => s.settings);
  const setSettings = useGame((s) => s.setSettings);
  const sound = useGame((s) => s.sound);
  const toggleSound = useGame((s) => s.toggleSound);
  const picked = QUALITY.find((q) => q.id === settings.quality)!;
  const effects = useGame((s) => s.effects);
  const toggleEffects = useGame((s) => s.toggleEffects);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center scrim p-6" role="dialog" aria-modal="true" aria-label={t("Regia: suono, immagine e comandi")}>
      <div className="flex max-h-full w-full max-w-4xl flex-col overflow-hidden sheet">
        <div className="flex items-center justify-between border-b border-line px-4 py-2">
          <p className="font-display text-lg tracking-[0.18em] text-fg">{t("REGIA")}</p>
          <button type="button" className="grid size-10 place-items-center text-muted" onClick={toggle} aria-label={t("Chiudi la regia")}>
            <X className="size-4" />
          </button>
        </div>
        <div className="grid min-h-0 grid-cols-2 gap-8 overflow-y-auto p-5">
          <div>
            <Title>{t("SUONO")}</Title>
            <Switch label={t("Suono acceso")} on={sound} onChange={toggleSound} />
            {FADERS.map((f) => (
              <Fader key={f.id} label={f.label} value={settings[f.id]} disabled={!sound} onChange={(value) => setSettings({ [f.id]: value } as Partial<Settings>)} />
            ))}
            <Title>{t("IMMAGINE")}</Title>
            <div className="grid grid-cols-4 gap-1" role="group" aria-label={t("Qualità dell'immagine")}>
              <button
                type="button"
                aria-pressed={settings.auto}
                onClick={() => setSettings({ auto: true })}
                className={`h-9 rounded-sm border text-sm ${settings.auto ? "border-accent bg-surface text-fg" : "border-line text-muted"}`}
              >
                {t("Automatica")}
              </button>
              {QUALITY.map((q) => (
                <button
                  key={q.id}
                  type="button"
                  aria-pressed={!settings.auto && settings.quality === q.id}
                  onClick={() => setSettings({ quality: q.id, auto: false })}
                  className={`h-9 rounded-sm border text-sm ${!settings.auto && settings.quality === q.id ? "border-accent bg-surface text-fg" : "border-line text-muted"}`}
                >
                  {q.label}
                </button>
              ))}
            </div>
            <p className="mt-1 text-xs text-faint">
              {settings.auto ? t("Il gioco misura la fluidità e sceglie da sé. Adesso: {0}.", picked.label.toLowerCase()) : picked.note} <Rate />
            </p>
            <Switch label={t("Effetti di lente: bagliore, fuoco, vignetta")} on={effects} onChange={toggleEffects} />
            <Switch label={t("Scosse e mano che trema")} on={settings.shake} onChange={() => setSettings({ shake: !settings.shake })} />
            <Fullscreen />
          </div>
          <div>
            <Title>{t("COMANDI")}</Title>
            <dl className="space-y-1 text-sm">
              {COMMANDS.map(([key, what]) => (
                <div key={key} className="grid grid-cols-[6.5rem_1fr] items-baseline gap-2">
                  <dt>
                    <Kbd>{key}</Kbd>
                  </dt>
                  <dd className="text-muted">{what}</dd>
                </div>
              ))}
            </dl>
            <Title>{t("ATTREZZI")}</Title>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm text-muted">
              {KIT.map((item) => (
                <p key={item.id} className="flex items-center gap-2">
                  <Kbd>{item.key.toUpperCase()}</Kbd> {item.label}
                </p>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** What the machine is doing with it, once a second. Empty until there is a reading. */
function Rate() {
  const [fps, setFps] = useState(meter.fps);
  useEffect(() => {
    const id = setInterval(() => setFps(meter.fps), 1000);
    return () => clearInterval(id);
  }, []);
  return fps > 0 ? <span className="whitespace-nowrap text-muted">{t("{0} fotogrammi al secondo.", fps)}</span> : null;
}

function Title({ children }: { children: ReactNode }) {
  return <p className="mb-2 mt-5 text-[10px] tracking-[0.2em] text-lcd first:mt-0">{children}</p>;
}

function Switch({ label, on, onChange }: { label: string; on: boolean; onChange: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={onChange} className="mt-1 flex w-full items-center justify-between gap-3 py-1.5 text-left text-sm text-fg">
      {label}
      <span className={`flex h-5 w-9 shrink-0 items-center rounded-full border px-0.5 ${on ? "justify-end border-accent bg-accent-dim" : "justify-start border-line bg-bg"}`}>
        <span className={`size-3.5 rounded-full ${on ? "bg-fg" : "bg-faint"}`} />
      </span>
    </button>
  );
}

function Fader({ label, value, disabled, onChange }: { label: string; value: number; disabled: boolean; onChange: (value: number) => void }) {
  return (
    <label className={`mt-1 grid grid-cols-[8rem_1fr_2.5rem] items-center gap-3 text-sm ${disabled ? "opacity-40" : ""}`}>
      <span className="text-muted">{label}</span>
      <input type="range" min={0} max={100} step={5} value={Math.round(value * 100)} disabled={disabled} onChange={(e) => onChange(Number(e.target.value) / 100)} className="fader" />
      <span className="text-right font-mono text-xs text-fg">{Math.round(value * 100)}</span>
    </label>
  );
}

function Fullscreen() {
  const [on, setOn] = useState(() => !!document.fullscreenElement);
  useEffect(() => {
    const sync = () => setOn(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  if (!document.fullscreenEnabled) return null;
  return <Switch label={t("Schermo intero")} on={on} onChange={() => void (on ? document.exitFullscreen() : document.documentElement.requestFullscreen())} />;
}
