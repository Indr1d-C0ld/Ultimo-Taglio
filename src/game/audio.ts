import { lang, locale } from "./i18n";
import { clapper, cut, explosion, fade, key, lid, makeDesk, hush, ping, prepare, relief, studioAir, type Air, type Bus, type Desk, type House, type Levels } from "./synth";

let ctx: AudioContext | null = null;
let muted = false;

/** Built with the first sound. The radio voice is the browser's own and takes its level when it speaks. */
let desk: Desk | null = null;
let levels: Levels = { master: 0.8, sfx: 1, score: 0.8, voice: 0.9, ambience: 0.8 };

function bus(name: "sfx" | "score" | "ambience"): Bus {
  desk ??= makeDesk(ctx!, ctx!.destination, { ...levels, master: muted ? 0 : levels.master });
  return desk[name];
}

export function setLevels(s: Levels) {
  levels = { master: s.master, sfx: s.sfx, score: s.score, voice: s.voice, ambience: s.ambience };
  if (desk && ctx) fade(desk, levels, muted, ctx.currentTime);
}

/** Holds everything that sounds while the scene is paused. */
export function holdAudio(held: boolean) {
  if (held) hushVoice();
  if (!ctx) return;
  if (held) void ctx.suspend();
  else void ctx.resume();
}

export function setMuted(next: boolean) {
  muted = next;
  if (next) hushVoice();
  if (desk && ctx) fade(desk, levels, muted, ctx.currentTime);
}

export function unlockAudio() {
  if (typeof window === "undefined") return;
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return;
  if (!ctx) ctx = new AC();
  if (ctx.state === "suspended") void ctx.resume();
}

/** Plays a recipe now, or `late` seconds from now. */
function play(recipe: (bus: Bus, at: number) => void, late = 0) {
  unlockAudio();
  if (!ctx || muted) return;
  recipe(bus("sfx"), ctx.currentTime + late);
}

export const beep = (freq = 880) => play((b, t) => ping(b, t, 0.05, { type: "square", from: freq, gain: 0.04, wet: 0.1 }));
export const click = () => play(key);
export const win = () => play(relief);
export const boom = () => play(explosion);
export const snip = () => play(cut);
export const unlatch = () => play(lid);
/** The arm of the slate comes down this long after the scene is called: see `.slate-arm` in the style sheet. */
export const clap = () => play(clapper, 0.92);
/** The meter settling on a reading. */
export const blip = () => play((b, t) => ping(b, t, 0.04, { from: 1320, gain: 0.05, wet: 0.1 }));
/** A crocodile clip biting a post. */
export const clamp = () =>
  play((b, t) => {
    ping(b, t, 0.03, { type: "triangle", from: 420, gain: 0.09, wet: 0.1 });
    ping(b, t + 0.012, 0.05, { from: 2900, gain: 0.025, wet: 0.15 });
  });

/** The studio around the bench. It starts with the player's first gesture, which is when a browser lets a page sound. */
let air: Air | null = null;
let house: House = { lights: 1, uv: false, xray: false, blast: false, listening: false };
let stirring: ReturnType<typeof setTimeout> | undefined;

export function openStudio() {
  unlockAudio();
  if (!ctx || air) return;
  prepare(ctx);
  air = studioAir(bus("ambience"), house);
  const next = (seconds: number) => {
    stirring = setTimeout(() => {
      // Nothing piles up behind a pause or a hidden tab.
      next(ctx?.state === "running" && !muted ? air!.stir() : 8);
    }, seconds * 1000);
  };
  clearTimeout(stirring);
  next(5);
}

export function setHouse(next: House) {
  house = next;
  air?.set(next);
}

/**
 * The score under a scene, made of oscillators: a low drone that opens up as the clock
 * runs down, a heartbeat that comes in past the middle and quickens, and a held
 * dissonance for the last stretch. `setTension` moves all three.
 */
interface Score {
  out: GainNode;
  drone: GainNode;
  filter: BiquadFilterNode;
  strings: GainNode;
  nodes: OscillatorNode[];
  timer: ReturnType<typeof setInterval>;
  tension: number;
  nextBeat: number;
}
let score: Score | null = null;

export function startScore() {
  unlockAudio();
  stopScore();
  if (!ctx) return;
  const audio = ctx;
  const out = audio.createGain();
  out.connect(bus("score").dry);
  // A little of it hangs in the room.
  const send = audio.createGain();
  send.gain.value = 0.3;
  out.connect(send);
  send.connect(bus("score").wet);

  const filter = audio.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 160;
  const drone = audio.createGain();
  drone.gain.value = 0;
  drone.gain.setTargetAtTime(0.05, audio.currentTime, 1.2);
  filter.connect(drone);
  drone.connect(out);

  const nodes: OscillatorNode[] = [];
  const voice = (type: OscillatorType, freq: number, to: AudioNode | AudioParam, level = 1) => {
    const osc = audio.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const g = audio.createGain();
    g.gain.value = level;
    osc.connect(g);
    // connect() is overloaded for nodes and params; the union needs a nudge.
    g.connect(to as AudioNode);
    osc.start();
    nodes.push(osc);
    return osc;
  };
  voice("sawtooth", 41.2, filter, 0.6);
  voice("sawtooth", 41.5, filter, 0.6);
  voice("sine", 61.7, filter, 0.9);

  // Two notes a semitone apart, shivering: the sound of a decision about to be wrong.
  const strings = audio.createGain();
  strings.gain.value = 0;
  const tremolo = audio.createGain();
  tremolo.gain.value = 0.6;
  voice("sine", 6.5, tremolo.gain, 0.4);
  tremolo.connect(strings);
  strings.connect(out);
  voice("triangle", 220, tremolo, 0.5);
  voice("triangle", 233.1, tremolo, 0.5);

  const timer = setInterval(() => {
    if (!score || !ctx) return;
    const now = ctx.currentTime;
    if (score.tension < 0.45 || now < score.nextBeat) return;
    // Lub-dub. From one beat every 1.1 s down to one every 0.42 s.
    const gap = 1.1 - (score.tension - 0.45) * 1.24;
    for (const [at, level] of [[0, 0.22], [0.13, 0.15]] as const) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.frequency.setValueAtTime(70, now + at);
      osc.frequency.exponentialRampToValueAtTime(42, now + at + 0.09);
      g.gain.setValueAtTime(level, now + at);
      g.gain.exponentialRampToValueAtTime(0.0001, now + at + 0.11);
      osc.connect(g);
      g.connect(score.out);
      osc.start(now + at);
      osc.stop(now + at + 0.14);
    }
    score.nextBeat = now + gap;
  }, 60);

  score = { out, drone, filter, strings, nodes, timer, tension: 0, nextBeat: 0 };
}

/** 0 at the opening of a scene, 1 at the last second. */
export function setTension(value: number) {
  if (!score || !ctx) return;
  const t = Math.min(1, Math.max(0, value));
  score.tension = t;
  const now = ctx.currentTime;
  score.filter.frequency.setTargetAtTime(160 + t * t * 620, now, 0.4);
  score.drone.gain.setTargetAtTime(0.05 + t * 0.05, now, 0.4);
  score.strings.gain.setTargetAtTime(t > 0.75 ? (t - 0.75) * 0.14 : 0, now, 0.3);
}

export function stopScore() {
  if (!score || !ctx) return;
  const done = score;
  score = null;
  clearInterval(done.timer);
  done.out.gain.setTargetAtTime(0, ctx.currentTime, 0.12);
  setTimeout(() => {
    for (const osc of done.nodes) osc.stop();
    done.out.disconnect();
  }, 700);
}

/** The burst of static that opens and closes a transmission. */
export const squelch = (dur = 0.16) => play((b, t) => hush(b, t, dur));

/**
 * Says a radio line aloud with the browser's own voice, when it has one for the language in use, between
 * two bursts of static. A machine without voices just gets the static and the written line.
 */
export function radioVoice(text: string) {
  squelch();
  if (muted || levels.voice === 0 || typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    const line = new SpeechSynthesisUtterance(text.replace(/[«»“”]/g, ""));
    line.lang = locale();
    const voice = synth.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang()));
    if (voice) line.voice = voice;
    line.rate = 1.08;
    line.pitch = 0.85;
    line.volume = levels.voice * levels.master;
    line.onend = () => squelch(0.1);
    synth.speak(line);
  } catch {
    // No voice on this machine: the line is in the log anyway.
  }
}

export function hushVoice() {
  if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
}
