import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { useGame } from "../store";
import { useAccent } from "./accents";
import { inspectPoint } from "./Device";
import { BLAST_SPARKS, EMBERS, Fireball, Shrapnel, Smoke, Streaks } from "./pyro";

/** How a scene ends on the bench: a blast from the igniter, or a quiet green light. */
export function Finale() {
  const phase = useGame((s) => s.phase);
  const bomb = useGame((s) => s.bomb);
  const exploded = useGame((s) => s.exploded);
  const at = useMemo(() => (bomb ? inspectPoint(bomb, "detonator", exploded) : null), [bomb, exploded]);
  if (!at) return null;
  if (phase === "boom") return <Blast at={at} />;
  if (phase === "safe") return <Relief at={at} />;
  return null;
}

/** The flash, the fire, what it throws and what it leaves. The shock wave is the grade's work: it bends the picture. */
function Blast({ at }: { at: THREE.Vector3 }) {
  const light = useAccent("#ff9a48", 14);
  const born = useRef<number | null>(null);
  useFrame(({ clock }) => {
    born.current ??= clock.elapsedTime;
    const t = clock.elapsedTime - born.current;
    // A spike, then a fire that flickers and dies down but keeps the wreck lit.
    const flicker = 0.75 + 0.25 * Math.sin(t * 23) * Math.sin(t * 13.7);
    // Held clear of the metal: a lamp that touches a polished face overflows the frame buffer.
    light.at.copy(at).y += 0.45;
    light.intensity = 95 * Math.exp(-t * 6) + (1.6 + 16 * Math.exp(-t * 0.9)) * flicker;
  });
  return (
    <group position={at}>
      <Fireball />
      <Streaks spec={BLAST_SPARKS} />
      <Streaks spec={EMBERS} />
      <Smoke />
      <Shrapnel />
    </group>
  );
}

/** Defused: the set breathes out. A soft green light comes up over the tube that never fired. */
function Relief({ at }: { at: THREE.Vector3 }) {
  const light = useAccent("#b8f08a", 5);
  const born = useRef<number | null>(null);
  useFrame(({ clock }) => {
    born.current ??= clock.elapsedTime;
    const t = clock.elapsedTime - born.current;
    light.at.copy(at).y += 0.5;
    light.intensity = 5 * (1 - Math.exp(-t * 1.5)) * (0.92 + Math.sin(t * 1.4) * 0.08);
  });
  return null;
}
