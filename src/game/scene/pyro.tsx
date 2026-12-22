import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";

const NOISE3 = /* glsl */ `
float h3(vec3 p){ p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(h3(i), h3(i+vec3(1,0,0)), f.x), mix(h3(i+vec3(0,1,0)), h3(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i+vec3(0,0,1)), h3(i+vec3(1,0,1)), f.x), mix(h3(i+vec3(0,1,1)), h3(i+vec3(1,1,1)), f.x), f.y), f.z); }
float turb(vec3 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ s += a * n3(p); p = p * 2.1 + 7.7; a *= 0.5; } return s; }
`;

/** A ball of burning gas: its skin boils outwards and is eaten from the edges as it cools. */
export function Fireball({ life = 0.8, size = 0.95 }: { life?: number; size?: number }) {
  const born = useRef<number | null>(null);
  const mesh = useRef<THREE.Mesh>(null);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { age: { value: 0 } },
        vertexShader: `${NOISE3} uniform float age; varying float vHeat; varying vec3 vP; varying vec3 vN; varying vec3 vV;
          void main(){ vec3 dir = normalize(position); float n = turb(dir * 2.3 + vec3(0.0, -age * 1.6, age)); vHeat = n; vP = dir;
            vec3 p = dir * (0.72 + n * 0.75) + vec3(0.0, age * age * 0.5, 0.0);
            vec4 w = modelMatrix * vec4(p, 1.0); vN = normalize(mat3(modelMatrix) * dir); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: `${NOISE3} uniform float age; varying float vHeat; varying vec3 vP; varying vec3 vN; varying vec3 vV;
          void main(){ float n = turb(vP * 4.6 + vec3(age * 0.8, -age * 2.6, 0.0)); float eaten = smoothstep(age - 0.12, age + 0.22, n * 0.75 + vHeat * 0.55);
            float face = pow(max(dot(normalize(vN), normalize(vV)), 0.0), 0.8); float heat = clamp((1.15 - age * 1.25) * (0.35 + n) * (0.4 + face), 0.0, 1.0);
            vec3 c = mix(vec3(0.10, 0.012, 0.0), vec3(2.1, 0.40, 0.035), smoothstep(0.05, 0.45, heat)); c = mix(c, vec3(5.2, 2.5, 0.62), smoothstep(0.42, 0.95, heat));
            gl_FragColor = vec4(c, eaten * smoothstep(0.0, 0.25, face)); }`,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  );
  useFrame(({ clock }) => {
    born.current ??= clock.elapsedTime;
    const age = (clock.elapsedTime - born.current) / life;
    material.uniforms.age!.value = age;
    if (!mesh.current) return;
    mesh.current.visible = age < 1.1;
    mesh.current.scale.setScalar(size * (0.12 + 0.88 * (1 - (1 - Math.min(1, age * 1.7)) ** 3)));
  });
  return (
    <mesh ref={mesh} material={material} renderOrder={8} raycast={() => undefined}>
      <icosahedronGeometry args={[1, 24]} />
    </mesh>
  );
}

interface StreakSpec {
  count: number;
  /** Speed range outwards, and upwards. */
  out: [number, number];
  up: [number, number];
  gravity: number;
  drag: number;
  life: [number, number];
  width: number;
  /** Seconds of travel each streak covers: how long its tail is. */
  tail: number;
  hot: [number, number, number];
  floor?: number;
}

/** Sparks drawn as the camera sees them: not dots but the line they travel while the shutter is open. */
export function Streaks({ spec, at = [0, 0, 0] }: { spec: StreakSpec; at?: [number, number, number] }) {
  const born = useRef<number | null>(null);
  const bits = useMemo(
    () =>
      Array.from({ length: spec.count }, () => {
        const a = Math.random() * Math.PI * 2;
        const o = THREE.MathUtils.lerp(spec.out[0], spec.out[1], Math.random() ** 1.6);
        return { v: new THREE.Vector3(Math.cos(a) * o, THREE.MathUtils.lerp(spec.up[0], spec.up[1], Math.random()), Math.sin(a) * o), life: THREE.MathUtils.lerp(spec.life[0], spec.life[1], Math.random()), phase: Math.random() * 10 };
      }),
    [spec],
  );
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 0.25, 1, 5), new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), spec.count);
    m.frustumCulled = false;
    m.raycast = () => undefined;
    m.renderOrder = 9;
    for (let i = 0; i < spec.count; i++) m.setColorAt(i, new THREE.Color(0, 0, 0));
    return m;
  }, [spec]);
  const o = useMemo(() => new THREE.Object3D(), []);
  const up = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  const tint = useMemo(() => new THREE.Color(), []);
  const speed = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock }) => {
    born.current ??= clock.elapsedTime;
    const t = clock.elapsedTime - born.current;
    bits.forEach((b, i) => {
      const k = t / b.life;
      const slow = Math.exp(-spec.drag * t);
      const run = (1 - slow) / Math.max(1e-3, spec.drag);
      const y = b.v.y * run - 0.5 * spec.gravity * t * t;
      const down = spec.floor !== undefined && y < spec.floor;
      o.position.set(b.v.x * run, down ? spec.floor! : y, b.v.z * run);
      speed.set(b.v.x * slow, down ? 0 : b.v.y * slow - spec.gravity * t, b.v.z * slow);
      const fast = speed.length();
      o.quaternion.setFromUnitVectors(up, fast > 1e-4 ? speed.divideScalar(fast) : up);
      const w = spec.width * Math.max(0, 1 - k * 0.7);
      o.scale.set(w, Math.max(w * 2, fast * spec.tail), w);
      if (k >= 1) o.scale.setScalar(0);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      const glow = Math.max(0, 1 - k) ** 1.4 * (0.75 + 0.25 * Math.sin(t * 40 + b.phase));
      mesh.setColorAt(i, tint.setRGB(spec.hot[0] * glow, spec.hot[1] * glow * (1 - k * 0.55), spec.hot[2] * glow * (1 - k * 0.8)));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.visible = t < spec.life[1];
  });
  return <primitive object={mesh} position={at} />;
}

export const BLAST_SPARKS: StreakSpec = { count: 260, out: [0.6, 6.5], up: [0.6, 6.2], gravity: 6.5, drag: 1.1, life: [0.35, 1.9], width: 0.0065, tail: 0.03, hot: [9, 4.4, 1.2], floor: -0.28 };
export const EMBERS: StreakSpec = { count: 90, out: [0.05, 0.9], up: [0.25, 1.1], gravity: -0.05, drag: 0.55, life: [2.2, 6.5], width: 0.005, tail: 0.02, hot: [5, 1.5, 0.25] };
export const CUT_SPARKS: StreakSpec = { count: 34, out: [0.1, 1.5], up: [0.2, 1.7], gravity: 4.2, drag: 1.4, life: [0.12, 0.6], width: 0.0022, tail: 0.028, hot: [9, 5.4, 2] };

/** Smoke in one draw: cards that face the lens, shaded by noise and lit by the fire they rise from. */
export function Smoke({ count = 34 }: { count?: number }) {
  const born = useRef<number | null>(null);
  const mesh = useMemo(() => {
    const card = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = card.index;
    geo.setAttribute("position", card.getAttribute("position"));
    geo.setAttribute("uv", card.getAttribute("uv"));
    const start = new Float32Array(count * 3);
    const drift = new Float32Array(count * 3);
    const seed = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 0.55;
      start.set([Math.cos(a) * r, Math.random() * 0.25, Math.sin(a) * r], i * 3);
      drift.set([Math.cos(a) * (0.1 + Math.random() * 0.42), 0.3 + Math.random() * 0.62, Math.sin(a) * (0.1 + Math.random() * 0.42)], i * 3);
      seed.set([Math.random(), Math.random()], i * 2);
    }
    geo.setAttribute("start", new THREE.InstancedBufferAttribute(start, 3));
    geo.setAttribute("drift", new THREE.InstancedBufferAttribute(drift, 3));
    geo.setAttribute("seed", new THREE.InstancedBufferAttribute(seed, 2));
    geo.instanceCount = count;
    const material = new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 } },
      vertexShader: `attribute vec3 start; attribute vec3 drift; attribute vec2 seed; uniform float time; varying vec2 vUv; varying float vLife; varying vec2 vSeed; varying float vUp;
        void main(){ float t = max(0.0, time - 0.10 - seed.x * 0.35); vLife = t / (3.4 + seed.y * 2.6); vUv = uv; vSeed = seed;
          vec3 c = start + drift * (1.0 - exp(-t * 0.75)) * 2.0; vUp = c.y; float size = (0.35 + t * (0.5 + seed.y * 0.35)) * step(0.001, t) * step(vLife, 1.0);
          float a = seed.x * 6.28 + t * (seed.y - 0.5) * 0.7; vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * position.xy * size;
          vec4 mv = modelViewMatrix * vec4(c, 1.0); mv.xy += q; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `${NOISE3} uniform float time; varying vec2 vUv; varying float vLife; varying vec2 vSeed; varying float vUp;
        void main(){ vec2 p = vUv - 0.5; float r = length(p) * 2.0; float n = turb(vec3(p * 3.4 + vSeed * 20.0, time * 0.22));
          float a = smoothstep(1.0, 0.15, r + (n - 0.45) * 1.1) * smoothstep(0.0, 0.08, vLife) * (1.0 - smoothstep(0.3, 1.0, vLife));
          vec3 lit = mix(vec3(0.035, 0.032, 0.034), vec3(0.15, 0.135, 0.13), n); float fire = exp(-time * 2.1) * exp(-vUp * 1.3); lit += vec3(2.4, 0.72, 0.12) * fire * (0.35 + n);
          gl_FragColor = vec4(lit, a * 0.3); }`,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    const m = new THREE.Mesh(geo, material);
    m.frustumCulled = false;
    m.raycast = () => undefined;
    m.renderOrder = 7;
    return m;
  }, [count]);
  useFrame(({ clock }) => {
    born.current ??= clock.elapsedTime;
    const t = clock.elapsedTime - born.current;
    (mesh.material as THREE.ShaderMaterial).uniforms.time!.value = t;
    mesh.visible = t < 7;
  });
  return <primitive object={mesh} />;
}

/** Bits of casing thrown clear: lit like everything else, they tumble and come to rest on the bench. */
export function Shrapnel({ count = 60 }: { count?: number }) {
  const born = useRef<number | null>(null);
  const bits = useMemo(
    () =>
      Array.from({ length: count }, () => {
        const a = Math.random() * Math.PI * 2;
        const out = 0.5 + Math.random() * 2.4;
        return { v: new THREE.Vector3(Math.cos(a) * out, 1.4 + Math.random() * 3.2, Math.sin(a) * out), spin: new THREE.Vector3(Math.random(), Math.random(), Math.random()).multiplyScalar(16), s: 0.012 + Math.random() * 0.032 };
      }),
    [count],
  );
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: "#2a2725", metalness: 0.6, roughness: 0.55 }), count);
    m.castShadow = true;
    m.frustumCulled = false;
    m.raycast = () => undefined;
    return m;
  }, [count]);
  const o = useMemo(() => new THREE.Object3D(), []);
  useFrame(({ clock }) => {
    born.current ??= clock.elapsedTime;
    const t = clock.elapsedTime - born.current;
    if (t > 4) return;
    bits.forEach((b, i) => {
      // When it lands, by the same parabola: from then on it neither moves nor turns.
      const land = (b.v.y + Math.sqrt(b.v.y ** 2 + 2 * 9.8 * 0.26)) / 9.8;
      const k = Math.min(t, land);
      const slow = Math.exp(-k * 0.4);
      o.position.set(b.v.x * k * slow, b.v.y * k - 4.9 * k * k, b.v.z * k * slow);
      o.rotation.set(b.spin.x * k, b.spin.y * k, b.spin.z * k);
      o.scale.set(b.s, b.s * 0.35, b.s * 1.5);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
  return <primitive object={mesh} />;
}
