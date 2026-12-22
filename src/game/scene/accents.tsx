import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";

/**
 * Passing lights: the UV lamp, a spark, an explosion. Mounting a light makes three.js rebuild
 * every material in the scene, a stall of half a second just when it matters most. So two point
 * lights are always there, and whoever needs one asks for it here; the brightest two win.
 */
export interface Accent {
  at: THREE.Vector3;
  color: THREE.Color;
  intensity: number;
  distance: number;
}
const live = new Set<Accent>();

/** An accent of one's own for as long as the component is mounted: write to it from a frame loop. */
export function useAccent(color: string, distance: number): Accent {
  const accent = useMemo<Accent>(() => ({ at: new THREE.Vector3(), color: new THREE.Color(color), intensity: 0, distance }), [color, distance]);
  useEffect(() => {
    live.add(accent);
    return () => void live.delete(accent);
  }, [accent]);
  return accent;
}

export function AccentLights() {
  const slots = [useRef<THREE.PointLight>(null), useRef<THREE.PointLight>(null)];
  useFrame(() => {
    const ranked = [...live].sort((a, b) => b.intensity - a.intensity);
    slots.forEach((slot, i) => {
      if (!slot.current) return;
      const a = ranked[i];
      slot.current.intensity = a?.intensity ?? 0;
      if (!a) return;
      slot.current.position.copy(a.at);
      slot.current.color.copy(a.color);
      slot.current.distance = a.distance;
    });
  });
  return (
    <>
      <pointLight ref={slots[0]} intensity={0} />
      <pointLight ref={slots[1]} intensity={0} />
    </>
  );
}
