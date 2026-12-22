/**
 * The sounds of the set, as recipes: no recordings, everything is made of noise and oscillators.
 * Each recipe is handed the desk it plays into, so the same code runs live in the game and
 * offline into a file, where it can be measured.
 */
import type { Settings } from "./settings";

export type Levels = Pick<Settings, "master" | "sfx" | "score" | "voice" | "ambience">;

/** A bus has a straight way out and one through the room, both under its own fader. */
export interface Bus {
  ctx: BaseAudioContext;
  dry: AudioNode;
  wet: AudioNode;
}

/** A bus of the desk itself: its two gains are the fader. */
interface Strip extends Bus {
  dry: GainNode;
  wet: GainNode;
}

export interface Desk {
  master: GainNode;
  sfx: Strip;
  score: Strip;
  ambience: Strip;
}

const FADERS = ["sfx", "score", "ambience"] as const;

export function makeDesk(ctx: BaseAudioContext, to: AudioNode, levels: Levels): Desk {
  const node = (value: number, next: AudioNode) => {
    const g = ctx.createGain();
    g.gain.value = value;
    g.connect(next);
    return g;
  };
  // A safety net after the faders: an explosion over score and air must not crackle.
  const net = ctx.createDynamicsCompressor();
  net.threshold.value = -5;
  net.knee.value = 4;
  net.ratio.value = 14;
  net.attack.value = 0.002;
  net.release.value = 0.18;
  // What is quicker than the net bends here instead of breaking: straight up to 0.6, never past 0.85.
  const ceiling = ctx.createWaveShaper();
  ceiling.curve = Float32Array.from({ length: 4097 }, (_, i) => {
    const v = i / 2048 - 1;
    const a = Math.abs(v);
    return a <= 0.6 ? v : Math.sign(v) * (0.6 + 0.25 * Math.tanh((a - 0.6) / 0.25));
  });
  net.connect(ceiling);
  ceiling.connect(to);
  const master = node(levels.master, net);
  const room = ctx.createConvolver();
  room.buffer = roomEcho(ctx);
  room.connect(master);
  const bus = (value: number): Strip => ({ ctx, dry: node(value, master), wet: node(value, room) });
  return { master, sfx: bus(levels.sfx), score: bus(levels.score), ambience: bus(levels.ambience) };
}

export function fade(desk: Desk, levels: Levels, muted: boolean, at: number) {
  desk.master.gain.setTargetAtTime(muted ? 0 : levels.master, at, 0.03);
  for (const name of FADERS) {
    desk[name].dry.gain.setTargetAtTime(levels[name], at, 0.03);
    desk[name].wet.gain.setTargetAtTime(levels[name], at, 0.03);
  }
}

/** A sound stage: large, but hung with cloth. A few early knocks off the walls, then a dark tail. */
function roomEcho(ctx: BaseAudioContext): AudioBuffer {
  const rate = ctx.sampleRate;
  const len = Math.floor(rate * 1.7);
  const echo = ctx.createBuffer(2, len, rate);
  for (let side = 0; side < 2; side++) {
    const d = echo.getChannelData(side);
    let low = 0;
    for (let i = 0; i < len; i++) {
      const t = i / rate;
      // The later, the duller: the cloth eats the highs first.
      const open = 0.5 * Math.exp(-t * 3.2) + 0.04;
      low += open * (Math.random() * 2 - 1 - low);
      d[i] = t < 0.012 ? 0 : low * Math.exp(-t * 4.3) * 0.5;
    }
    for (const [ms, level] of [[17, 0.4], [29, 0.3], [41, 0.24], [58, 0.17], [83, 0.12]] as const) {
      const at = Math.floor(((ms + side * 3.7) / 1000) * rate);
      for (let i = 0; i < 40; i++) d[at + i]! += (Math.random() * 2 - 1) * level * (1 - i / 40);
    }
  }
  return echo;
}

/** Noise is the same for everybody: made once per context, then entered at a random point. */
type Shade = "white" | "brown";
const NOISE = new WeakMap<BaseAudioContext, Record<Shade, AudioBuffer>>();
const NOISE_SECONDS = 5;
function noise(ctx: BaseAudioContext, shade: Shade): AudioBuffer {
  let both = NOISE.get(ctx);
  if (!both) {
    const make = (brown: boolean) => {
      const buffer = ctx.createBuffer(2, ctx.sampleRate * NOISE_SECONDS, ctx.sampleRate);
      const seam = Math.floor(ctx.sampleRate * 0.05);
      for (let side = 0; side < 2; side++) {
        const d = buffer.getChannelData(side);
        const raw = new Float32Array(d.length + seam);
        let low = 0;
        for (let i = 0; i < raw.length; i++) {
          const w = Math.random() * 2 - 1;
          low = (low + 0.02 * w) / 1.02;
          raw[i] = brown ? low * 3.5 : w;
        }
        d.set(raw.subarray(0, d.length));
        // What would have come after the end melts into the beginning: a loop neither clicks nor dips.
        for (let i = 0; i < seam; i++) {
          const k = ((i / seam) * Math.PI) / 2;
          d[i] = raw[i]! * Math.sin(k) + raw[d.length + i]! * Math.cos(k);
        }
      }
      return buffer;
    };
    both = { white: make(false), brown: make(true) };
    NOISE.set(ctx, both);
  }
  return both[shade];
}

/** Everything slow to prepare, done while the slate is up and not on the frame of the blast. */
export const prepare = (ctx: BaseAudioContext) => void noise(ctx, "white");

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

interface Out {
  gain: number;
  /** Seconds to full level: 1 ms unless said. */
  attack?: number;
  /** −1 left, 1 right. */
  pan?: number;
  /** Share sent through the room. */
  wet?: number;
}

/** Envelope, place in the stereo field and the two ways out. Returns where to plug the source. */
function strip(bus: Bus, at: number, dur: number, { gain, attack = 0.001, pan = 0, wet = 0.15 }: Out): AudioNode {
  const env = bus.ctx.createGain();
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(gain, at + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  const place = bus.ctx.createStereoPanner();
  place.pan.value = pan;
  env.connect(place);
  place.connect(bus.dry);
  if (wet > 0) {
    const send = bus.ctx.createGain();
    send.gain.value = wet;
    place.connect(send);
    send.connect(bus.wet);
  }
  return env;
}

interface Grain extends Out {
  shade?: Shade;
  filter?: BiquadFilterType;
  from: number;
  to?: number;
  q?: number;
}

/** A piece of filtered noise: hisses, knocks, roars. */
function grain(bus: Bus, at: number, dur: number, g: Grain) {
  const src = bus.ctx.createBufferSource();
  src.buffer = noise(bus.ctx, g.shade ?? "white");
  src.loop = true;
  const f = bus.ctx.createBiquadFilter();
  f.type = g.filter ?? "bandpass";
  f.Q.value = g.q ?? 0.8;
  f.frequency.setValueAtTime(g.from, at);
  if (g.to) f.frequency.exponentialRampToValueAtTime(g.to, at + dur);
  src.connect(f);
  f.connect(strip(bus, at, dur, g));
  src.start(at, Math.random() * (NOISE_SECONDS - 1));
  src.stop(at + dur + 0.02);
}

interface Ping extends Out {
  type?: OscillatorType;
  from: number;
  to?: number;
}

/** One oscillator, struck: bodies, metal, beeps. */
export function ping(bus: Bus, at: number, dur: number, p: Ping) {
  const osc = bus.ctx.createOscillator();
  osc.type = p.type ?? "sine";
  osc.frequency.setValueAtTime(p.from, at);
  if (p.to) osc.frequency.exponentialRampToValueAtTime(p.to, at + dur);
  osc.connect(strip(bus, at, dur, p));
  osc.start(at);
  osc.stop(at + dur + 0.02);
}

/** A small piece of metal, struck: partials that are not harmonics, the high ones dying first. */
function metal(bus: Bus, at: number, base: number, dur: number, out: Out) {
  for (const [ratio, level] of [[1, 1], [1.71, 0.6], [2.83, 0.4], [4.19, 0.22]] as const)
    ping(bus, at, dur / Math.sqrt(ratio), { ...out, from: base * ratio * rnd(0.99, 1.01), gain: out.gain * level });
}

/**
 * Crackle: hundreds of tiny snaps, each its own size and place. As nodes they would be hundreds
 * of nodes, so they are written straight into one buffer. `rate` is snaps per second over time.
 */
function crackle(bus: Bus, at: number, dur: number, rate: (t: number) => number, highpass: number, out: Out) {
  const busiest = rate(0);
  const { ctx } = bus;
  const buffer = ctx.createBuffer(2, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
  const [l, r] = [buffer.getChannelData(0), buffer.getChannelData(1)];
  for (let t = 0; t < dur; t += -Math.log(1 - Math.random()) / Math.max(1, rate(t))) {
    const start = Math.floor(t * ctx.sampleRate);
    const len = Math.floor(ctx.sampleRate * rnd(0.0004, 0.0035));
    // As they thin out they also shrink: a late one must not sound like a shot.
    const amp = Math.random() ** 2.6 * (0.25 + 0.75 * Math.sqrt(Math.min(1, rate(t) / busiest)));
    const side = Math.random();
    for (let i = 0; i < len && start + i < l.length; i++) {
      const v = (Math.random() * 2 - 1) * amp * (1 - i / len) ** 2;
      l[start + i]! += v * (1 - side * 0.8);
      r[start + i]! += v * (0.2 + side * 0.8);
    }
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const f = ctx.createBiquadFilter();
  f.type = "highpass";
  f.frequency.value = highpass;
  const level = ctx.createGain();
  level.gain.value = out.gain;
  src.connect(f);
  f.connect(level);
  level.connect(bus.dry);
  const send = ctx.createGain();
  send.gain.value = out.wet ?? 0.15;
  level.connect(send);
  send.connect(bus.wet);
  src.start(at);
}

/**
 * The device goes off. In the order it is seen: the flash (a crack), the ball of fire (a blow in
 * the chest and a roar that closes as the gas cools), the casing landing on the bench, embers.
 */
export function explosion(bus: Bus, at: number) {
  // The low end also goes through a bent curve: the overtones let small speakers tell of it.
  const bend = bus.ctx.createWaveShaper();
  bend.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 2.6));
  const trim = bus.ctx.createGain();
  trim.gain.value = 0.62;
  bend.connect(trim);
  trim.connect(bus.dry);
  const into = bus.ctx.createGain();
  into.connect(bend);
  const body: Bus = { ctx: bus.ctx, dry: into, wet: bus.wet };

  grain(bus, at, 0.07, { filter: "highpass", from: 1100, gain: 0.85, attack: 0.0005, wet: 0.5 });
  ping(body, at, 0.55, { from: 170, to: 38, gain: 0.95, wet: 0.35 });
  ping(body, at, 2.1, { from: 62, to: 27, gain: 0.55, attack: 0.008, wet: 0.1 });
  // The blow comes back off the far wall.
  ping(body, at + 0.13, 0.5, { from: 72, to: 34, gain: 0.35, wet: 0.4 });

  grain(body, at, 2.8, { shade: "brown", filter: "lowpass", from: 5200, to: 120, q: 0.4, gain: 0.95, attack: 0.012, wet: 0.35 });
  // And the thunder that stays when the roar is over.
  grain(bus, at + 0.05, 6.5, { shade: "brown", filter: "lowpass", from: 420, to: 70, q: 0.5, gain: 0.6, attack: 0.25, wet: 0.5 });
  grain(bus, at + 0.01, 1.5, { from: 1700, to: 240, q: 0.5, gain: 0.75, attack: 0.02, wet: 0.4 });
  // Fire breathing: shorter gusts over the roar, each a little weaker.
  for (let i = 0; i < 5; i++) grain(bus, at + 0.22 + i * rnd(0.16, 0.24), 0.42, { shade: "brown", from: rnd(260, 620), to: 150, q: 0.9, gain: 0.55 * 0.72 ** i, attack: 0.09, pan: rnd(-0.5, 0.5), wet: 0.3 });

  // The casing, thrown clear: most of it lands between half a second and one, then bounces.
  for (let i = 0; i < 20; i++) {
    const land = at + rnd(0.38, 1.25);
    const pan = rnd(-0.85, 0.85);
    const size = Math.random();
    const base = 700 + 2600 * (1 - size);
    const level = 0.035 + 0.075 * size;
    let next = land;
    let gap = rnd(0.09, 0.2);
    for (let hop = 0; hop < 3; hop++) {
      const k = 0.45 ** hop;
      grain(bus, next, 0.03, { from: 420 + base * 0.3, q: 1.4, gain: level * 1.6 * k, pan, wet: 0.3 });
      metal(bus, next, base, 0.05 + 0.14 * size, { gain: level * k, pan, wet: 0.3 });
      next += gap;
      gap *= 0.55;
    }
  }
  crackle(bus, at + 0.25, 6, (t) => 90 * Math.exp(-t * 0.75) + 3, 1400, { gain: 0.3, wet: 0.25 });
}

/** Cutters through a live wire: the jaws, the copper giving way, and the spray of sparks. */
export function cut(bus: Bus, at: number) {
  metal(bus, at, 2350, 0.05, { gain: 0.05, wet: 0.2 });
  grain(bus, at, 0.014, { from: 3300, q: 1.2, gain: 0.42, wet: 0.2 });
  ping(bus, at + 0.022, 0.06, { type: "triangle", from: 640, to: 210, gain: 0.2, wet: 0.2 });
  grain(bus, at + 0.022, 0.03, { from: 900, q: 1, gain: 0.3, wet: 0.2 });
  // The arc: mains hum torn into a buzz, gone in a blink.
  const arc = bus.ctx.createBiquadFilter();
  arc.type = "bandpass";
  arc.frequency.value = 2600;
  arc.Q.value = 0.7;
  arc.connect(bus.dry);
  const live: Bus = { ctx: bus.ctx, dry: arc, wet: bus.wet };
  ping(live, at + 0.024, 0.13, { type: "sawtooth", from: 104, to: 88, gain: 0.5, wet: 0 });
  grain(bus, at + 0.024, 0.2, { filter: "highpass", from: 5200, gain: 0.13, attack: 0.004, wet: 0.2 });
  crackle(bus, at + 0.03, 0.75, (t) => 420 * Math.exp(-t * 6) + 6, 2600, { gain: 0.6, wet: 0.25 });
}

/** The clapperboard: wood on wood, twice within a blink, and the studio answering. */
export function clapper(bus: Bus, at: number) {
  for (const [late, level] of [[0, 1], [0.021, 0.45]] as const) {
    grain(bus, at + late, 0.05, { from: 1750, q: 0.7, gain: 0.8 * level, attack: 0.0005, wet: 0.55 });
    ping(bus, at + late, 0.045, { type: "triangle", from: 880, to: 520, gain: 0.22 * level, wet: 0.5 });
  }
}

/** The cover comes up: two catches, a dry hinge, the stop. */
export function lid(bus: Bus, at: number) {
  for (const [late, pan] of [[0, -0.35], [0.1, 0.35]] as const) {
    grain(bus, at + late, 0.025, { from: 2400, q: 1.1, gain: 0.3, pan, wet: 0.25 });
    metal(bus, at + late, 1480, 0.09, { gain: 0.045, pan, wet: 0.3 });
    ping(bus, at + late, 0.06, { type: "triangle", from: 300, to: 160, gain: 0.14, pan, wet: 0.2 });
  }
  // A hinge sticks and slips: a run of tiny knocks through the body of the case.
  for (let t = 0.2; t < 0.82; t += rnd(0.011, 0.03) * (1 + Math.abs(t - 0.45) * 2.4)) {
    grain(bus, at + t, 0.02, { from: rnd(620, 760) + 500 * t, q: 7, gain: 0.16 * Math.sin((Math.PI * (t - 0.16)) / 0.7), wet: 0.3 });
  }
  grain(bus, at + 0.9, 0.1, { shade: "brown", filter: "lowpass", from: 420, to: 120, gain: 0.55, wet: 0.35 });
}

/** The big switch of the house lights, thrown somewhere in the dark. */
export function breaker(bus: Bus, at: number, on: boolean) {
  grain(bus, at, 0.03, { from: 1250, q: 1, gain: 0.16, pan: -0.6, wet: 0.9 });
  ping(bus, at, 0.16, { from: on ? 150 : 118, to: 58, gain: 0.3, pan: -0.6, wet: 0.8 });
}

/** A fluorescent tube catching: a couple of false starts. */
export function strike(bus: Bus, at: number) {
  for (const late of [0, 0.13, 0.21]) {
    metal(bus, at + late, 3900, 0.05, { gain: 0.02, pan: 0.2, wet: 0.3 });
    ping(bus, at + late, 0.06, { type: "sawtooth", from: 100, gain: 0.035, pan: 0.2, wet: 0.2 });
  }
}

/** Radio static: level until it is cut off. */
export function hush(bus: Bus, at: number, dur: number) {
  const src = bus.ctx.createBufferSource();
  src.buffer = noise(bus.ctx, "white");
  const f = bus.ctx.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.value = 2200;
  f.Q.value = 0.8;
  const g = bus.ctx.createGain();
  g.gain.setValueAtTime(0.05, at);
  g.gain.setValueAtTime(0.05, at + dur * 0.8);
  g.gain.linearRampToValueAtTime(0.0001, at + dur);
  src.connect(f);
  f.connect(g);
  g.connect(bus.dry);
  src.start(at, Math.random() * (NOISE_SECONDS - 1), dur + 0.02);
}

/** A key of the device, or a notch of its wheels. */
export function key(bus: Bus, at: number) {
  grain(bus, at, 0.012, { from: 2100, q: 1, gain: 0.2, wet: 0.08 });
  ping(bus, at, 0.03, { type: "triangle", from: 260, to: 170, gain: 0.1, wet: 0.08 });
}

/** Made safe: three notes going up, and a warm chord that opens with the green light. */
export function relief(bus: Bus, at: number) {
  [523.25, 659.25, 783.99].forEach((f, i) => ping(bus, at + i * 0.12, 0.3 + i * 0.25, { type: "triangle", from: f, gain: 0.075, wet: 0.5 }));
  for (const f of [130.81, 196, 261.63, 329.63, 493.88]) {
    for (const off of [-1.5, 1.5]) ping(bus, at + 0.3, 4.2, { type: "triangle", from: f + off * (f / 440), gain: 0.028, attack: 1.1, pan: off * 0.4, wet: 0.6 });
  }
}

/** What is switched on around the bench. */
export interface House {
  /** 0–1: how much of the studio is lit. */
  lights: number;
  uv: boolean;
  xray: boolean;
  /** The device has just gone off: for a while the ears hear nothing this small. */
  blast: boolean;
  /** The stethoscope is on: the ear closes to everything else, and nothing may be mistaken for a beat. */
  listening: boolean;
}

export interface Air {
  set: (house: House) => void;
  /** Now and then the studio makes a noise of its own. Returns seconds until the next one. */
  stir: () => number;
  stop: () => void;
}

/** The studio when nobody speaks: moving air, the lamps, and whatever is switched on. */
export function studioAir(bus: Bus, first: House): Air {
  const { ctx } = bus;
  const nodes: AudioScheduledSourceNode[] = [];
  const all = ctx.createGain();
  all.gain.setValueAtTime(0.0001, ctx.currentTime);
  all.connect(bus.dry);
  const layer = (to: AudioNode = all) => {
    const g = ctx.createGain();
    g.gain.value = 0;
    g.connect(to);
    return g;
  };
  const filter = (type: BiquadFilterType, freq: number, q: number, to: AudioNode) => {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    f.connect(to);
    return f;
  };
  const run = (node: AudioScheduledSourceNode) => {
    node.start();
    nodes.push(node);
  };
  const osc = (type: OscillatorType, freq: number, level: number, to: AudioNode | AudioParam) => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = level;
    o.connect(g);
    g.connect(to as AudioNode);
    run(o);
  };
  const wind = (shade: Shade, to: AudioNode) => {
    const src = ctx.createBufferSource();
    src.buffer = noise(ctx, shade);
    src.loop = true;
    src.connect(to);
    run(src);
  };

  // Air through a duct, never quite steady.
  const duct = layer();
  duct.gain.value = 0.085;
  osc("sine", 0.07, 0.02, duct.gain);
  osc("sine", 0.19, 0.01, duct.gain);
  wind("brown", filter("lowpass", 330, 0.4, duct));
  const hiss = layer();
  hiss.gain.value = 0.0035;
  wind("white", filter("bandpass", 2600, 0.35, hiss));

  // Tungsten on a dimmer sings at twice the mains.
  const lamps = layer();
  osc("sine", 100, 0.012, lamps);
  osc("sine", 200, 0.005, lamps);
  osc("sawtooth", 100, 0.02, filter("bandpass", 900, 1.1, lamps));

  const tube = layer();
  osc("sawtooth", 100, 0.05, filter("bandpass", 1900, 2.2, tube));
  osc("sine", 100, 0.012, tube);

  const plate = layer();
  osc("sine", 116, 0.014, plate);
  osc("sine", 116.6, 0.01, plate);
  osc("triangle", 415, 0.005, plate);

  let now: House | null = null;
  const set = (house: House) => {
    const t = ctx.currentTime;
    lamps.gain.setTargetAtTime(house.lights, t, 0.18);
    tube.gain.setTargetAtTime(house.uv ? 1 : 0, t, house.uv ? 0.12 : 0.04);
    plate.gain.setTargetAtTime(house.xray ? 1 : 0, t, 0.25);
    if (house.blast && !now?.blast) {
      all.gain.cancelScheduledValues(t);
      all.gain.setTargetAtTime(0, t, 0.02);
      all.gain.setTargetAtTime(1, t + 2.5, 1.6);
    } else if (!house.blast) {
      all.gain.cancelScheduledValues(t);
      all.gain.setTargetAtTime(house.listening ? 0.12 : 1, t, now ? 0.15 : 0.9);
    }
    if (now && house.uv && !now.uv) strike(bus, t + 0.05);
    if (now && !house.blast && house.lights < 0.5 !== now.lights < 0.5) breaker(bus, t, house.lights >= 0.5);
    now = house;
  };
  set(first);

  const stir = () => {
    if (!now?.listening) offstage(bus, ctx.currentTime + 0.02, now ? now.lights : 1);
    return rnd(6, 16);
  };
  const stop = () => {
    all.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
    for (const node of nodes) node.stop(ctx.currentTime + 0.6);
  };
  return { set, stir, stop };
}

/** One small noise from beyond the light: far, quiet, mostly room. */
export function offstage(bus: Bus, at: number, lights = 1, pick = Math.random()) {
  const pan = rnd(-0.9, 0.9);
  if (pick < 0.28) {
    // Old boards settling.
    for (let i = 0; i < 9; i++) grain(bus, at + i * rnd(0.018, 0.04), 0.03, { from: rnd(380, 520), q: 9, gain: 0.3, pan, wet: 0.8 });
  } else if (pick < 0.5 && lights > 0.5) {
    // The housing of a hot lamp, ticking as it stretches.
    for (let i = 0, t = at; i < 3; i++, t += rnd(0.2, 0.9)) metal(bus, t, rnd(2700, 3300), 0.05, { gain: 0.02, pan: -0.7, wet: 0.5 });
  } else if (pick < 0.75) {
    // Somebody crosses the stage.
    const steps = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < steps; i++) grain(bus, at + i * rnd(0.52, 0.6), 0.09, { shade: "brown", filter: "lowpass", from: 300, to: 110, gain: 0.5 * (1 - i / (steps + 2)), pan: pan * (1 - i * 0.15), wet: 1 });
  } else {
    // A stand put down, a long way off.
    metal(bus, at, rnd(420, 560), 0.4, { gain: 0.022, pan, wet: 1 });
    grain(bus, at, 0.05, { from: 700, gain: 0.05, pan, wet: 1 });
  }
}
