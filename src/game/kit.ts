import { localized, t } from "./i18n";
import type { Bomb, Tool } from "./types";

export type KitGroup = "mano" | "misura" | "banco";

export interface KitItem {
  id: Tool;
  /** Shortcut. Digits belong to the bomb's keypad, T U X E F R P Q to the view. */
  key: string;
  label: string;
  group: KitGroup;
  fits: string;
  blurb: string;
}

export const KIT: KitItem[] = localized([
  { id: "occhio", key: "o", label: "Occhio", group: "mano", fits: "Tutto il banco", blurb: "Seleziona. Non taglia, non sposta." },
  { id: "maneggio", key: "g", label: "Maneggio", group: "mano", fits: "Assetto", blurb: "Trascina per sollevare e inclinare l'ordigno: mostra cosa c'è sotto. Lasci, e torna giù." },
  { id: "pinzette", key: "z", label: "Pinzette", group: "mano", fits: "Ponticelli", blurb: "Staccano un coccodrillo. A coperchio aperto, sul microswitch, è il finale." },
  { id: "multimetro", key: "m", label: "Multimetro", group: "misura", fits: "Morsetti", blurb: "Due sonde. Verso, perla, e se la cella passa da quel tratto." },
  { id: "stetoscopio", key: "s", label: "Stetoscopio", group: "misura", fits: "Antenna", blurb: "Fa sentire il battito del ricevitore. Contarlo tocca a te." },
  { id: "nastro", key: "n", label: "Nastro", group: "misura", fits: "Fili", blurb: "Segna un tratto già letto. Non cambia il circuito." },
  { id: "tronchese", key: "c", label: "Tronchese", group: "banco", fits: "Fili", blurb: "Apre un tratto. Solo a banco aperto, solo se sai dov'è." },
  { id: "cacciavite", key: "v", label: "Cacciavite", group: "banco", fits: "Chiusure", blurb: "Alza il coperchio. Prima il ponticello su SW-A e SW-B." },
  { id: "brugola", key: "b", label: "Brugola", group: "banco", fits: "Vite del grano", blurb: "Serra il grano d'inclinazione. Il cacciavite delle chiusure non entra." },
  { id: "ponticello", key: "k", label: "Coccodrilli", group: "banco", fits: "Coppie di morsetti", blurb: "Microswitch, oppure COND + sul carico fittizio. Mai sull'innesco." },
  { id: "pila", key: "l", label: "Pila di servizio", group: "banco", fits: "Timer spento", blurb: "Monouso. Riaccende il vetro. Non ricuce il filo dell'alimentazione." },
], ["label", "fits", "blurb"]);

export const KIT_GROUPS: { id: KitGroup; label: string }[] = localized([
  { id: "mano", label: "Mano" },
  { id: "misura", label: "Misura" },
  { id: "banco", label: "Banco" },
], ["label"]);

export function kitItem(id: Tool): KitItem {
  return KIT.find((item) => item.id === id) ?? KIT[0]!;
}

export function fitLine(bomb: Bomb | null, id: string | null): string {
  if (!bomb || !id) return t("Ogni pezzo ha l'attrezzo giusto. Il colore di un filo non è un attrezzo.");
  if (bomb.wires.some((w) => w.id === id)) {
    return t("Fili: multimetro sui due capi, nastro per segnarli, tronchese solo a percorso chiaro.");
  }
  if (id === "latch") return t("Chiusure: cacciavite, dopo i coccodrilli su SW-A e SW-B.");
  const kind = bomb.modules.find((m) => m.id === id)?.kind;
  switch (kind) {
    case "tilt":
      return t("Vite del grano: brugola. Poi, se serve, il maneggio.");
    case "cap":
      return t("Condensatore: coccodrilli fra COND + e CARICO FITTIZIO.");
    case "leds":
      return t("Cluster: si guarda. I lampi in un ciclo sono la seconda cifra.");
    case "receiver":
      return t("Antenna: stetoscopio, poi conta i battiti.");
    case "battery":
      return t("Cella: multimetro su BAT +. Se il vetro è morto, la pila di servizio è una sola.");
    case "timer":
      return t("Timer: si guarda. La pila di servizio lo riaccende, non il filo.");
    case "detonator":
      return t("Innesco: solo il multimetro. Il ponte si legge lì, in percentuale. Un coccodrillo sul tubo chiude la scena.");
    case "keypad":
      return t("Tastierino: le dita, quattro cifre, poi OK.");
    case "dial":
      return t("Contatore B: le ruote, a mano. Non serve un attrezzo.");
    case "plate":
      return t("Piatto: occhio. Gli ordini sul metallo mentono.");
    case "harness":
      return t("Cablaggio: multimetro, un tratto alla volta. I giunti sono morsetti.");
    default:
      return t("Seleziona un modulo o un filo. La borsa dice cosa impugnare.");
  }
}
