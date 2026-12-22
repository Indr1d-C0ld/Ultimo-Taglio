import { terminalLabel } from "./palette";
import type { RunState, Tool } from "./types";

/** The scene the guided rehearsal is shot on: six wires, every ordinary guard, all four digits to find. */
export const GUIDE = { seed: "PROVA73", difficulty: "comparsa" as const };

export interface GuideStep {
  n: number;
  of: number;
  title: string;
  /** What to do now. */
  text: string;
  /** Why it is done that way: the part worth remembering in the next scene. */
  why: string;
  tool?: Tool;
  /** Posts to light up on the bench. */
  posts: string[];
  /** Module the step is about. */
  module?: string;
}

/**
 * Where the pupil stands, read off the scene itself: no script to fall out of step with, and
 * whoever goes ahead alone finds the guide already there. `pad` is the player's own code pad.
 */
export function guideStep(s: RunState, pad: readonly string[]): GuideStep | null {
  const b = s.bomb;
  if (!b || s.phase !== "play") return null;
  const of = 9;
  const step = (n: number, title: string, text: string, why: string, more: Partial<GuideStep> = {}): GuideStep => ({ n, of, title, text, why, posts: [], ...more });
  /** A digit typed but wrong sends the pupil back to look again. */
  const digit = (i: number) => (pad[i] ? pad[i] === b.code[i] : false);
  const again = (i: number) => (pad[i] && !digit(i) ? `Hai scritto ${pad[i]}, ma non torna: riguarda con calma. ` : "");

  if (!s.pressureShunted) {
    return step(1, "Metti in sicura la copertura", "Prendi i coccodrilli dalla borsa (K) e clicca prima SW-A, poi SW-B: i due morsetti sul davanti.", "Sotto il coperchio c'è un microswitch. Aprire senza ponticellarlo è il modo più rapido di finire la scena.", { tool: "ponticello", posts: ["sw-a", "sw-b"] });
  }
  if (!s.lidOpen) {
    return step(2, "Apri", "Prendi il cacciavite (V) e clicca una delle due chiusure cromate.", "Ogni pezzo vuole il suo attrezzo. La borsa dice a che cosa serve ciascuno.", { tool: "cacciavite" });
  }
  if (b.gates.cap && !s.capDumped) {
    return step(3, "Scarica il condensatore", `Di nuovo i coccodrilli (K): ${terminalLabel("cap-hot")}, poi ${terminalLabel("cap-load")}.`, "Finché è carico, tagliare il filo sbagliato basta a farlo scaricare sull'innesco.", { tool: "ponticello", posts: ["cap-hot", "cap-load"], module: "cap" });
  }
  if (!s.codeUnlocked) {
    if (!digit(0)) {
      return step(4, "Prima cifra: la luce UV", `${again(0)}Accendi la lampada UV (U) e gira intorno alla valigetta trascinando: su un fianco brilla una cifra. Scrivila nella prima casella qui sotto.`, "La cifra cambia posto a ogni scena: fianchi, retro, piano e, in valigetta, anche sotto la base.");
    }
    if (!digit(1)) {
      return step(5, "Seconda cifra: i lampi", `${again(1)}Spegni la UV (U), fai doppio clic sul cluster di lampade e conta i lampi fra una pausa e l'altra: vanno nella seconda casella. Esc per tornare al banco.`, "Il doppio clic ispeziona da vicino qualunque modulo: è il modo normale di studiare il banco.", { tool: "occhio", module: "leds" });
    }
    if (!digit(2)) {
      return step(6, "Terza cifra: i battiti", `${again(2)}Prendi lo stetoscopio (S), clicca il ricevitore con l'antenna e conta i battiti. Fa due giri, così puoi ricontrollare: terza casella.`, "In ripresa l'antenna ruba secondi finché il codice non la zittisce. Dove non c'è, la cifra è incisa sul piatto, alla riga CIAK.", { tool: "stetoscopio", module: "receiver" });
    }
    if (s.knownWireIds.length < b.wires.length) {
      const probing = s.probeA ? `Sonda su ${terminalLabel(s.probeA)}: ora l'altro capo dello stesso filo. ` : "";
      const next = b.wires.find((w) => !s.knownWireIds.includes(w.id))!;
      return step(7, `Misura i fili · ${s.knownWireIds.length} su ${b.wires.length}`, `${probing}Multimetro (M): clicca i due morsetti alle estremità di un filo. Fallo con tutti; quelli accesi sono i capi del prossimo.`, "I colori non dicono niente. Lo strumento sì: se un tratto sta sul percorso dalla cella all'innesco è una trappola.", { tool: "multimetro", posts: s.probeA ? [next.a, next.b].filter((id) => id !== s.probeA) : [next.a, next.b] });
    }
    if (!digit(3)) {
      return step(8, "Quarta cifra: il conto", `${again(3)}È il numero dei fili meno quello delle trappole. Apri il taccuino (T): le trappole sono segnate in rosso.`, "È la formula incisa sul piatto. Gli ordini intorno, tipo «taglia il rosso», mentono sempre.");
    }
    return step(8, "Batti il codice", `Scrivi ${pad.join("")} sul tastierino, o direttamente con i numeri della tastiera, poi Invio.`, "Il codice apre il relè sulla linea dell'inibitore. Prima, nessun taglio la aprirebbe.", { module: "keypad" });
  }
  const line = b.wires.find((w) => w.role === "sicura" && !s.cutIds.includes(w.id));
  return step(9, "Il taglio", "Tronchese (C). Sul taccuino la linea che va da INIBITORE a BAT − è segnata LINEA: taglia uno di quei fili.", "È sempre quella la strada, in ogni scena. Più avanti può avere due rami in parallelo, e servono due tagli.", { tool: "tronchese", posts: line ? [line.a, line.b] : [] });
}
