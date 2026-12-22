import { t } from "../i18n";
import { Environment, Lightformer, OrbitControls, useProgress } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Bloom, DepthOfField, EffectComposer, N8AO, ToneMapping } from "@react-three/postprocessing";
import { ToneMappingMode, type DepthOfFieldEffect, type EffectComposer as ComposerImpl } from "postprocessing";
import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from "react";
import * as THREE from "three";
import { judgeWindow, loadFailures, mayLift, meter, newJudge, steadyRate, storeFailures, type Judge } from "../autoQuality";
import type { Quality } from "../settings";
import { fx, useGame } from "../store";
import { Device, inspectPoint, roomDrop } from "./Device";
import { Finale } from "./Finale";
import { GradeEffect } from "./grade";
import { HandSurface, ToolInHand } from "./Hand";
import { AccentLights, useAccent } from "./accents";
import { CUT_SPARKS, Fireball, Shrapnel, Smoke, Streaks } from "./pyro";
import { Backlot, KEY, Stage, useHouseLights } from "./Stage";

/** Density and shadow map size by picture quality. */
const PICTURE = {
  alta: { density: 2, pixels: 8.3e6, shadow: 2048, samples: 4, ao: "medium" as const, halfAo: true },
  media: { density: 1.25, pixels: 3.7e6, shadow: 1024, samples: 4, ao: "performance" as const, halfAo: true },
  bassa: { density: 1, pixels: 1.6e6, shadow: 512, samples: 0, ao: null, halfAo: true },
};

/** Pixels to draw per CSS pixel: what the screen has, within what the level may spend. A 4K monitor is four ordinary ones. */
function useDensity(quality: Quality) {
  const [, look] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    window.addEventListener("resize", look);
    return () => window.removeEventListener("resize", look);
  }, []);
  const { density, pixels } = PICTURE[quality];
  return Math.max(0.5, Math.min(window.devicePixelRatio, density, Math.sqrt(pixels / (window.innerWidth * window.innerHeight))));
}

export function BombCanvas() {
  const quality = useGame((s) => s.settings.quality);
  const density = useDensity(quality);
  return (
    <>
    <Canvas
      // three no longer ships the old soft variant: its plain PCF map is the filtered one now.
      shadows="percentage"
      dpr={density}
      camera={{ position: [1.85, 1.45, 2.35], fov: 34, near: 0.08, far: 40 }}
      gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping }}
      onCreated={({ gl }) => {
        gl.setClearColor("#050608");
        gl.toneMappingExposure = 1;
      }}
    >
      <color attach="background" args={["#050608"]} />
      <fogExp2 attach="fog" args={["#07090d", 0.055]} />
      <Lights />
      <HandSurface>
        <Stage />
        <Shake>
          <Suspense fallback={null}>
            <Device />
            <Prewarm />
            <SetReady />
          </Suspense>
        </Shake>
      </HandSurface>
      <Backlot />
      <ToolInHand />
      <Finale />
      <Controls />
      <Clock />
      <Watch />
      <Maneggio />
      <DevHandle />
      <Effects />
    </Canvas>
    <Dressing />
    </>
  );
}

/**
 * Lens work: soft shade where things touch, lamps that bleed, a depth of field that melts the
 * studio behind the bench and, in a close look, everything but the inspected part; then the
 * colour grade. With the composer running the renderer no longer tone-maps, so a pass does it.
 */
function Effects() {
  const on = useGame((s) => s.effects);
  const bomb = useGame((s) => s.bomb);
  const inspectId = useGame((s) => s.inspectId);
  const exploded = useGame((s) => s.exploded);
  const quality = useGame((s) => s.settings.quality);
  const lens = useRef<DepthOfFieldEffect>(null);
  const near = useRef({ at: new THREE.Vector3(), range: 3.1 });
  const grade = useMemo(() => new GradeEffect(quality === "bassa" ? { fringe: 0, grain: 0.03 } : {}), [quality]);
  useEffect(() => () => grade.dispose(), [grade]);
  // The passes stay in place and only their settings change. Adding and removing one on a running
  // composer leaves depth buffers in formats that cannot be copied into each other, and on a
  // real GPU the picture freezes from then on.
  useEffect(() => {
    const point = bomb && inspectId ? inspectPoint(bomb, inspectId, exploded) : null;
    near.current = { at: point ?? new THREE.Vector3(0, 0, 0), range: point ? 0.8 : 3.1 };
  }, [bomb, inspectId, exploded]);
  const mood = useRef({ uv: 0, xray: 0, danger: 0, boom: -1 });
  const spot = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock, camera }, delta) => {
    const st = useGame.getState();
    const k = 1 - Math.exp(-7 * Math.min(delta, 0.1));
    const m = mood.current;
    const play = st.phase === "play";
    m.uv += ((st.uv && st.phase !== "boot" ? 1 : 0) - m.uv) * k;
    m.xray += ((st.xray && play ? 1 : 0) - m.xray) * k;
    const last = st.twinLeft ?? (st.mode === "ripresa" ? st.secondsLeft : 99);
    const heat = play && last <= 15 ? (1 - last / 15) * (0.6 + 0.4 * Math.sin(clock.elapsedTime * 7)) : 0;
    m.danger += (heat - m.danger) * k;
    grade.set("clock", clock.elapsedTime);
    grade.set("uvLamp", m.uv);
    grade.set("xray", m.xray);
    grade.set("danger", m.danger);
    if (st.phase === "boom" && m.boom < 0) m.boom = clock.elapsedTime;
    if (st.phase !== "boom") m.boom = -1;
    const age = m.boom < 0 ? 0 : (clock.elapsedTime - m.boom) / 0.9;
    const blast = grade.uniforms.get("blast")!.value as THREE.Vector3;
    if (age > 0 && age < 1 && st.bomb && st.settings.shake) {
      spot.copy(inspectPoint(st.bomb, "detonator", st.exploded) ?? spot).project(camera);
      blast.set(spot.x * 0.5 + 0.5, spot.y * 0.5 + 0.5, age);
    } else blast.z = 0;
    if (lens.current) {
      const target = (lens.current.target ??= near.current.at.clone());
      target.lerp(near.current.at, k);
      const coc = lens.current.cocMaterial;
      coc.worldFocusRange += (near.current.range - coc.worldFocusRange) * k;
    }
  });
  // The composer follows the size of the canvas by itself, but not its density.
  const lab = useRef<ComposerImpl>(null);
  const size = useThree((s) => s.size);
  const density = useThree((s) => s.viewport.dpr);
  useEffect(() => lab.current?.setSize(size.width, size.height), [size, density, quality]);
  if (!on) return null;
  const q = PICTURE[quality];
  return (
    <EffectComposer ref={lab} key={quality} multisampling={q.samples}>
      {q.ao ? <N8AO aoRadius={0.32} distanceFalloff={0.7} intensity={2.6} quality={q.ao} halfRes={q.halfAo} color="#0a0605" /> : <></>}
      {quality === "bassa" ? <></> : <DepthOfField ref={lens} worldFocusRange={3.1} bokehScale={4.2} resolutionScale={0.5} />}
      {/* Threshold above white: only lamps, the filament, sparks and displays bleed, not lit leather. */}
      <Bloom mipmapBlur luminanceThreshold={1.7} luminanceSmoothing={0.3} intensity={0.55} radius={0.72} />
      <ToneMapping mode={ToneMappingMode.NEUTRAL} />
      <primitive object={grade} />
    </EffectComposer>
  );
}

/**
 * Two sources with a side each, as on a set: a tungsten Fresnel from behind, which draws the
 * edges and lights the haze, and a large cold softbox over the camera's shoulder, which fills.
 */
function Lights() {
  const map = useGame((s) => PICTURE[s.settings.quality].shadow);
  const drop = useGame((s) => (s.bomb ? roomDrop(s.bomb.archetype) : 0));
  const blackout = useGame((s) => s.phase === "play" && s.mods.includes("luci-basse"));
  const house = useHouseLights();
  const key = useRef<THREE.SpotLight>(null);
  const soft = useRef<THREE.SpotLight>(null);
  const fill = useRef<THREE.DirectionalLight>(null);
  const sky = useRef<THREE.HemisphereLight>(null);
  const armed = useRef<THREE.PointLight>(null);
  const tick = useRef(0);
  useFrame(({ clock, scene }) => {
    // Redrawing the whole bench for each lamp costs more than drawing it for the eye. Shadows
    // move slowly here: the hard one is refreshed every other frame, the soft one every fourth.
    tick.current += 1;
    for (const [lamp, every, turn] of [[key.current, 2, 0], [soft.current, 4, 1]] as const) {
      if (!lamp?.castShadow) continue;
      lamp.shadow.autoUpdate = false;
      if (tick.current % every === turn || !lamp.shadow.map) lamp.shadow.needsUpdate = true;
    }
    const h = house.current;
    const st = useGame.getState();
    if (key.current) key.current.intensity = 44 * h;
    if (soft.current) soft.current.intensity = 52 * h;
    if (fill.current) fill.current.intensity = 1.15 * h;
    if (sky.current) sky.current.intensity = 0.05 + 0.3 * h;
    // The device breathes a little red of its own, faster as time runs out.
    const rate = st.phase === "play" && st.mode === "ripresa" ? (st.secondsLeft < 30 ? 6 : 2.2) : 1.2;
    if (armed.current) armed.current.intensity = st.phase === "safe" ? 0 : (0.28 + 0.16 * Math.sin(clock.elapsedTime * rate)) * (0.25 + 0.75 * h);
    scene.environmentIntensity = 0.04 + 0.5 * h;
  });
  return (
    <>
      <hemisphereLight ref={sky} args={["#a9bdd6", "#2a1a10", 0.35]} />
      <group position={[0, drop, 0]}>
        <spotLight
          key={`key-${map}`}
          ref={key}
          position={KEY}
          angle={0.42}
          penumbra={0.75}
          decay={2}
          color="#ffc489"
          castShadow
          shadow-mapSize-width={map}
          shadow-mapSize-height={map}
          shadow-camera-near={1.5}
          shadow-camera-far={9}
          shadow-bias={-0.0003}
          shadow-normalBias={0.018}
          shadow-radius={5}
        />
        <spotLight
          key={`soft-${map}`}
          ref={soft}
          position={[2.7, 3.9, 2.2]}
          angle={0.62}
          penumbra={1}
          decay={2}
          color="#dfe9f7"
          castShadow={map > 512}
          shadow-mapSize-width={map}
          shadow-mapSize-height={map}
          shadow-camera-near={1.5}
          shadow-camera-far={9}
          shadow-bias={-0.0003}
          shadow-normalBias={0.02}
          shadow-radius={9}
        />
      </group>
      <directionalLight ref={fill} position={[-1.5, 2.5, 5]} color="#8fb4e6" />
      <pointLight ref={armed} position={[0.15, 0.5, 0.1]} color="#ff3a22" distance={3.2} />
      <AccentLights />
      <Blacklight />
      {blackout && <Torch />}
      {/* Built in code, no download: long soft panels, because chrome and glass show what is around them. */}
      <Environment resolution={512} frames={1}>
        <color attach="background" args={["#05060a"]} />
        <Lightformer form="rect" intensity={5} color="#ffd2a0" position={[-4, 3.2, -3.4]} scale={[2.4, 2.4, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={3.2} color="#dbe8fb" position={[3.4, 4.6, 2.6]} scale={[4.6, 1.6, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={1.5} color="#8fb8f0" position={[5, 1.4, -3]} scale={[0.5, 4, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={1.1} color="#6fa8d8" position={[-5, 1.2, 3]} scale={[0.6, 4, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={0.5} color="#ffb070" position={[0, 0.6, -6]} scale={[9, 0.5, 1]} target={[0, 0, 0]} />
      </Environment>
    </>
  );
}

/** The UV lamp: one tube over the front of the bench, one behind. */
function Blacklight() {
  const front = useAccent("#6a3cff", 7);
  const back = useAccent("#3a5cff", 6);
  useFrame((_, delta) => {
    const st = useGame.getState();
    const on = st.uv && st.phase !== "boot" ? 1 : 0;
    const k = 1 - Math.exp(-9 * Math.min(delta, 0.1));
    front.at.set(0.4, 1.6, 1.2);
    back.at.set(-1.4, 1.1, -1);
    front.intensity += (11 * on - front.intensity) * k;
    back.intensity += (4 * on - back.intensity) * k;
  });
  return null;
}

/** Draws the fire once, out of sight, while the set is being dressed: its shaders are then ready when the bench goes up. */
function Prewarm() {
  const [done, setDone] = useState(false);
  const frames = useRef(0);
  useFrame(() => {
    frames.current += 1;
    if (frames.current === 4) setDone(true);
  });
  if (done) return null;
  return (
    <group position={[0, -1.2, 0]} scale={0.001}>
      <Fireball />
      <Streaks spec={CUT_SPARKS} />
      <Smoke count={2} />
      <Shrapnel count={2} />
    </group>
  );
}

/** Blackout: a hand torch that sits at the camera and lights whatever it looks at. */
function Torch() {
  const light = useRef<THREE.SpotLight>(null);
  const target = useMemo(() => new THREE.Object3D(), []);
  useFrame(({ camera }) => {
    if (!light.current) return;
    light.current.position.copy(camera.position);
    camera.getWorldDirection(target.position).multiplyScalar(3).add(camera.position);
    target.updateMatrixWorld();
  });
  return (
    <>
      <primitive object={target} />
      <spotLight ref={light} target={target} angle={0.3} penumbra={0.55} intensity={38} distance={9} color="#fff1d6" />
    </>
  );
}

/** Shown while models are on their way: with an empty table and no word, a slow line looks like a fault. */
function Dressing() {
  const ready = useGame((s) => s.ready);
  const { loaded, total } = useProgress();
  if (ready) return null;
  const share = total ? loaded / total : 0;
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center bg-bg" role="status">
      <p className="font-display text-2xl tracking-widest text-fg">{t("ALLESTIMENTO DEL SET")}</p>
      <div className="mt-3 h-1 w-64 bg-surface">
        <div className="h-full bg-lcd transition-[width] duration-200" style={{ width: `${Math.round(share * 100)}%` }} />
      </div>
      <p className="mt-2 text-xs text-muted">{t("L'orologio parte quando l'ordigno è sul banco.")}</p>
    </div>
  );
}

/** Mounted with the set and hidden with it: while anything on the bench is still loading, the clock waits. */
function SetReady() {
  const setReady = useGame((s) => s.setReady);
  useLayoutEffect(() => {
    setReady(true);
    return () => setReady(false);
  }, [setReady]);
  return null;
}

function Shake({ children }: { children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    const d = Math.min(delta, 0.1);
    const st = useGame.getState();
    let amp = fx.shake;
    if (fx.shake > 0) fx.shake = Math.max(0, fx.shake - d * 0.55);
    else {
      if (st.phase === "play" && st.mode === "ripresa" && st.secondsLeft > 0 && st.secondsLeft <= 12) {
        amp = 0.004 + (12 - st.secondsLeft) * 0.0014;
      }
      if (st.phase === "play" && st.bridgeHot && st.bridge > 0.7) {
        amp = Math.max(amp, 0.012 + (st.bridge - 0.7) * 0.06);
      }
    }
    if (!ref.current) return;
    if (amp <= 0 || st.paused || !st.settings.shake) {
      ref.current.position.set(0, 0, 0);
      return;
    }
    ref.current.position.set((Math.random() - 0.5) * amp, (Math.random() - 0.5) * amp * 0.65, 0);
  });
  return <group ref={ref}>{children}</group>;
}

function Clock() {
  const acc = useRef(0);
  useFrame((_, delta) => {
    // Real elapsed time, so a low frame rate does not slow the countdown.
    // The reducer clamps a single tick, which covers a stalled tab.
    const d = Math.min(delta, 0.5);
    const st = useGame.getState();
    if (st.phase !== "play" || st.paused || !st.ready) return;
    acc.current += d;
    const need = st.listenLeft > 0 ? 0.1 : 0.25;
    if (acc.current >= need) {
      const step = acc.current;
      acc.current = 0;
      useGame.getState().dispatch({ type: "tick", dt: step });
    }
  });
  return null;
}

/** Seconds in a reading, and seconds left out after anything that stalls the picture by itself. */
const READING = 3;
const SETTLE = 2.5;

/** Counts the frames as they really come and, if the player left the choice to the game, acts on it. */
function Watch() {
  const auto = useGame((s) => s.settings.auto);
  const quality = useGame((s) => s.settings.quality);
  const take = useGame((s) => s.take);
  const judge = useRef<Judge | null>(null);
  const reading = useRef({ last: 0, from: 0, gaps: [] as number[] });
  const rest = (seconds: number) => {
    reading.current.gaps = [];
    reading.current.from = performance.now() + seconds * 1000;
  };
  // A change of level or of scene rebuilds textures and shaders: that is not how the picture runs.
  useEffect(() => rest(SETTLE), [quality, take]);
  // Back to automatic after a choice by hand: start with an open mind.
  useEffect(() => {
    judge.current = newJudge(auto ? loadFailures() : {});
  }, [auto]);
  // A better picture, if one is due.
  const lift = useCallback(() => {
    const st = useGame.getState();
    const upper = judge.current && st.settings.auto ? mayLift(judge.current, st.settings.quality, Date.now()) : null;
    if (!upper) return;
    judge.current!.fluid = 0;
    st.autoSettle(upper, false);
  }, []);
  // The slate is up: nobody will see the picture change behind it.
  useEffect(() => {
    if (take) lift();
  }, [take, lift]);
  useFrame(() => {
    const now = performance.now();
    const r = reading.current;
    const gap = now - r.last;
    r.last = now;
    const st = useGame.getState();
    // A hidden tab, a sleeping laptop, models still landing.
    if (gap > 1000 || document.hidden || !st.ready) return rest(1);
    if (now < r.from) return;
    r.gaps.push(gap);
    if (now - r.from < READING * 1000) return;
    const fps = steadyRate(r.gaps);
    meter.fps = Math.round(fps);
    rest(0);
    if (!st.settings.auto || !judge.current || st.paused || (st.phase !== "boot" && st.phase !== "play")) return;
    const v = judgeWindow(judge.current, st.settings.quality, fps, Date.now());
    if (JSON.stringify(v.judge.failed) !== JSON.stringify(judge.current.failed)) storeFailures(v.judge.failed);
    judge.current = v.judge;
    if (v.quality !== st.settings.quality) st.autoSettle(v.quality, v.lighter);
    else if (st.phase === "boot") lift();
  });
  return null;
}

/** Development only: lets a test script project bench points to the screen and click them for real. */
function DevHandle() {
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as { __utCamera?: THREE.Camera }).__utCamera = camera;
  }, [camera]);
  return null;
}

function Maneggio() {
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    const el = gl.domElement;
    let last: { x: number; y: number } | null = null;
    const down = (e: PointerEvent) => {
      if (e.button !== 0) return;
      if (useGame.getState().tool !== "maneggio" || useGame.getState().phase !== "play") return;
      last = { x: e.clientX, y: e.clientY };
    };
    const move = (e: PointerEvent) => {
      if (!last) return;
      const dx = (e.clientX - last.x) / 260;
      const dy = (e.clientY - last.y) / 260;
      last = { x: e.clientX, y: e.clientY };
      useGame.getState().dispatch({ type: "rotate", dx: dy, dz: -dx });
    };
    // The hand holds the prop up only while the button is down; letting go rests it on the table.
    const up = () => {
      if (last) useGame.getState().dispatch({ type: "reset-attitude" });
      last = null;
    };
    el.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => {
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
  }, [gl]);
  return null;
}

const HOME = { target: new THREE.Vector3(0, 0.05, 0), eye: new THREE.Vector3(1.85, 1.45, 2.35) };

/** Width of the modules that are wider than the common small footprint. */
const FOOTPRINT: Partial<Record<string, number>> = { harness: 1.15, plate: 0.9, timer: 0.78, leds: 0.62 };

function Controls() {
  const tool = useGame((s) => s.tool);
  const phase = useGame((s) => s.phase);
  const inspectId = useGame((s) => s.inspectId);
  const exploded = useGame((s) => s.exploded);
  const camera = useThree((s) => s.camera);
  const controls = useRef<OrbitControlsImpl>(null);
  /** Where the camera is flying to; null once it has arrived or the player takes over. */
  const flight = useRef<{ target: THREE.Vector3; eye: THREE.Vector3; pace?: number } | null>(null);
  const wasInspecting = useRef(false);

  // Close look: fly in over the module, keeping the side the player was looking from.
  useEffect(() => {
    const c = controls.current;
    const bomb = useGame.getState().bomb;
    const point = inspectId && bomb ? inspectPoint(bomb, inspectId, exploded) : null;
    if (point && c) {
      const from = camera.position.clone().sub(c.target).setY(0);
      if (from.lengthSq() < 1e-4) from.set(0, 0, 1);
      // Stand back far enough to frame the whole module: the bus strip is three times a keypad.
      const kind = bomb?.modules.find((m) => m.id === inspectId)?.kind;
      const reach = 0.55 + (kind ? (FOOTPRINT[kind] ?? 0.46) : 0.46) * 1.05;
      from.normalize().multiplyScalar(reach * 0.6);
      flight.current = { target: point, eye: point.clone().add(new THREE.Vector3(from.x, reach * 0.8, from.z)) };
      wasInspecting.current = true;
    } else if (wasInspecting.current) {
      flight.current = { target: HOME.target.clone(), eye: HOME.eye.clone() };
      wasInspecting.current = false;
    }
  }, [inspectId, exploded, camera]);

  useEffect(() => {
    controls.current?.target.copy(HOME.target);
    controls.current?.update();
  }, []);

  // The lobby is a poster: the prop turns between two columns, sized to the gap they leave.
  const width = useThree((s) => s.size.width);
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    if (phase !== "boot") return;
    cam.zoom = THREE.MathUtils.clamp((width - 780) / 1020, 0.55, 1);
    cam.updateProjectionMatrix();
    return () => {
      cam.zoom = 1;
      cam.updateProjectionMatrix();
    };
  }, [phase, width, camera]);

  // Action: while the slate is up the camera is still far back, then it comes in to the bench.
  const take = useGame((s) => s.take);
  useEffect(() => {
    const st = useGame.getState();
    const c = controls.current;
    if (!c || !take || st.phase !== "play") return;
    c.target.copy(HOME.target);
    if (st.settings.shake && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      camera.position.copy(HOME.eye).applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.5).multiplyScalar(1.4);
      flight.current = { target: HOME.target.clone(), eye: HOME.eye.clone(), pace: 1.7 };
    } else camera.position.copy(HOME.eye);
    c.update();
  }, [take, camera]);

  // The scene is over: step back and take in the whole bench.
  useEffect(() => {
    if (phase !== "boom" && phase !== "safe") return;
    if (useGame.getState().inspectId) useGame.getState().setInspect(null);
    wasInspecting.current = false;
    flight.current = { target: HOME.target.clone(), eye: HOME.eye.clone().multiplyScalar(1.12) };
  }, [phase]);

  useFrame((_, delta) => {
    const c = controls.current;
    const goal = flight.current;
    if (!c || !goal) return;
    const k = 1 - Math.exp(-(goal.pace ?? 7) * Math.min(delta, 0.1));
    c.target.lerp(goal.target, k);
    camera.position.lerp(goal.eye, k);
    c.update();
    if (camera.position.distanceTo(goal.eye) < 0.004 && c.target.distanceTo(goal.target) < 0.004) flight.current = null;
  });

  useEffect(() => {
    const onView = (event: Event) => {
      const type = (event as CustomEvent<string>).detail;
      const c = controls.current;
      if (!c) return;
      const st = useGame.getState();
      if (type === "reset") {
        if (st.inspectId) st.setInspect(null);
        else flight.current = { target: HOME.target.clone(), eye: HOME.eye.clone() };
      } else if (type === "zoom-in" || type === "zoom-out") {
        flight.current = null;
        const offset = camera.position.clone().sub(c.target);
        offset.multiplyScalar(type === "zoom-in" ? 0.82 : 1.2);
        const dist = offset.length();
        if (dist > 0.4 && dist < 9) camera.position.copy(c.target.clone().add(offset));
        c.update();
      } else if (type === "focus") {
        if (st.bomb?.modules.some((m) => m.id === st.selectedId)) st.setInspect(st.selectedId);
      }
    };
    window.addEventListener("ut-view", onView);
    return () => window.removeEventListener("ut-view", onView);
  }, [camera]);

  return (
    <OrbitControls
      ref={controls}
      // With the hand on the prop the left button tilts it; the right one still moves the camera.
      mouseButtons={
        tool === "maneggio" && phase === "play"
          ? { LEFT: -1 as THREE.MOUSE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }
          : { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }
      }
      enablePan
      // A drag or a pinch always wins over a flight in progress.
      onStart={() => {
        flight.current = null;
      }}
      minDistance={inspectId ? 0.3 : 1.15}
      maxDistance={5.8}
      // A little below the horizon, to read the walls from low down; never under the table.
      maxPolarAngle={1.59}
      minPolarAngle={0.18}
    />
  );
}
