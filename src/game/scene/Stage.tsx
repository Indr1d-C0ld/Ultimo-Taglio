import { RoundedBox } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { lang, t } from "../i18n";
import type { Quality } from "../settings";
import { houseLights, useGame } from "../store";
import { bake } from "./bake";
import { roomDrop } from "./Device";
import { makeSurface, makeWall, release, type Surface } from "./surfaces";

/** Top of the bench. Every shell rests its underside here. */
const TOP = -0.255;
const FLOOR = -1.95;
/** Lamp that throws the key light, and where its beam lands. */
export const KEY = new THREE.Vector3(-3.35, 2.5, -2.9);

const DETAIL: Record<Quality, { wood: number; rest: number; dust: number }> = {
  alta: { wood: 2048, rest: 1024, dust: 520 },
  media: { wood: 1024, rest: 512, dust: 260 },
  bassa: { wood: 1024, rest: 512, dust: 0 },
};

/** The light of the studio, following the switches with the inertia of a lamp. */
export function useHouseLights() {
  const target = useGame(houseLights);
  const level = useRef(target);
  useFrame((_, delta) => {
    level.current += (target - level.current) * (1 - Math.exp(-6 * Math.min(delta, 0.1)));
  });
  return level;
}

function useDrop() {
  return useGame((s) => (s.bomb ? roomDrop(s.bomb.archetype) : 0));
}

/** What the hand can reach: the bench and what stands on it. */
export function Stage() {
  const drop = useDrop();
  const quality = useGame((s) => s.settings.quality);
  return (
    <group position={[0, drop, 0]}>
      <Bench quality={quality} />
      <Slate key={lang()} />
    </group>
  );
}

/** The sound stage beyond it. Kept out of the pointer's way: a tool must not jump to a wall seven metres off. */
export function Backlot() {
  const drop = useDrop();
  const quality = useGame((s) => s.settings.quality);
  return (
    <group position={[0, drop, 0]}>
      <Studio quality={quality} />
      <Gear />
      {DETAIL[quality].dust > 0 && <Beam />}
      {DETAIL[quality].dust > 0 && <Dust count={DETAIL[quality].dust} />}
    </group>
  );
}

/** Frees the textures of the level just left. Only once they are replaced: they are never needed again, the new ones are. */
function useReplaced(now: Surface | THREE.Texture) {
  const kept = useRef(now);
  useEffect(() => {
    if (kept.current !== now) release(kept.current);
    kept.current = now;
  }, [now]);
}

/** Workbench in old planks, with a hide mat to work on. */
function Bench({ quality }: { quality: Quality }) {
  const gl = useThree((s) => s.gl);
  // Keyed by size, not by level: two levels that share a size must not bake the same planks twice.
  const { wood: fine, rest } = DETAIL[quality];
  const wood = useMemo(() => makeSurface(gl, "wood", fine, [4.6, 2.8], 1.6), [gl, fine]);
  const hide = useMemo(() => makeSurface(gl, "hide", rest, [3.1, 2.15], 1.1), [gl, rest]);
  useReplaced(wood);
  useReplaced(hide);
  const legs = useMemo(() => {
    const group = new THREE.Group();
    const steel = new THREE.MeshStandardMaterial({ color: "#1b1c1f", metalness: 0.85, roughness: 0.48 });
    const bar = (w: number, h: number, d: number, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), steel);
      m.position.set(x, y, z);
      group.add(m);
    };
    const tall = TOP - 0.13 - FLOOR;
    for (const x of [-2.05, 2.05]) {
      for (const z of [-1.18, 1.18]) bar(0.1, tall, 0.1, x, FLOOR + tall / 2, z);
      bar(0.08, 0.08, 2.3, x, FLOOR + 0.35, 0);
      bar(0.08, 0.1, 2.4, x, TOP - 0.18, 0);
    }
    bar(4.1, 0.1, 0.07, 0, TOP - 0.18, -1.2);
    bar(4.1, 0.1, 0.07, 0, TOP - 0.18, 1.2);
    bar(4.1, 0.07, 0.07, 0, FLOOR + 0.35, 0);
    bake(group, "bench-legs");
    return group;
  }, []);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, TOP - 0.012, 0]} receiveShadow>
        <planeGeometry args={[4.6, 2.8]} />
        <meshPhysicalMaterial {...wood} normalScale={new THREE.Vector2(0.9, 0.9)} clearcoat={0.28} clearcoatRoughness={0.42} envMapIntensity={0.7} />
      </mesh>
      <RoundedBox args={[4.62, 0.13, 2.82]} radius={0.02} smoothness={3} position={[0, TOP - 0.079, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#2a160b" roughness={0.6} />
      </RoundedBox>
      <RoundedBox args={[3.1, 0.02, 2.15]} radius={0.009} smoothness={2} position={[0, TOP - 0.0105, 0.04]} receiveShadow>
        <meshStandardMaterial color="#0d0c0c" roughness={0.75} />
      </RoundedBox>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, TOP + 0.0002, 0.04]} receiveShadow>
        <planeGeometry args={[3.08, 2.13]} />
        <meshStandardMaterial {...hide} normalScale={new THREE.Vector2(0.55, 0.55)} envMapIntensity={0.6} />
      </mesh>
      <Stitches />
      <primitive object={legs} />
    </group>
  );
}

/** Saddle stitch round the mat. */
function Stitches() {
  const mesh = useMemo(() => {
    const w = 1.49;
    const d = 1.015;
    const at: [number, number, number][] = [];
    for (let x = -w; x <= w; x += 0.045) at.push([x, -d, 0], [x, d, 0]);
    for (let z = -d; z <= d; z += 0.045) at.push([-w, z, Math.PI / 2], [w, z, Math.PI / 2]);
    const m = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.0028, 0.022, 3, 6).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#8a6a3c", roughness: 0.8 }), at.length);
    const o = new THREE.Object3D();
    at.forEach(([x, z, r], i) => {
      o.position.set(x, TOP + 0.002, z + 0.04);
      o.rotation.set(0, r, 0);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    return m;
  }, []);
  return <primitive object={mesh} />;
}

/** Floor and the wall that runs all the way round. */
function Studio({ quality }: { quality: Quality }) {
  const gl = useThree((s) => s.gl);
  const { rest } = DETAIL[quality];
  const bricks = quality === "alta" ? 512 : 256;
  const wall = useMemo(() => makeWall(gl, bricks), [gl, bricks]);
  const floor = useMemo(() => {
    const s = makeSurface(gl, "concrete", rest, [8, 8], 1);
    for (const tex of [s.map, s.normalMap, s.roughnessMap]) tex.repeat.set(2, 2);
    return s;
  }, [gl, rest]);
  useReplaced(wall);
  useReplaced(floor);
  const paint = useRef<THREE.MeshBasicMaterial>(null);
  const house = useHouseLights();
  useFrame(() => paint.current?.color.setScalar(house.current));
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, FLOOR, 0]} receiveShadow>
        <planeGeometry args={[16, 16]} />
        <meshStandardMaterial {...floor} envMapIntensity={0.5} />
      </mesh>
      <mesh position={[0, FLOOR + 3.4, 0]}>
        <cylinderGeometry args={[7.4, 7.4, 6.9, 72, 1, true]} />
        <meshBasicMaterial ref={paint} map={wall} side={THREE.BackSide} />
      </mesh>
    </group>
  );
}

/** What a sound stage is full of. Silhouettes: seen dark, far and out of focus. Merged into one mesh per material. */
function Gear() {
  const lens = useRef<THREE.MeshBasicMaterial>(null);
  const small = useRef<THREE.MeshBasicMaterial>(null);
  const house = useHouseLights();
  const group = useMemo(() => {
    const root = new THREE.Group();
    const black = new THREE.MeshStandardMaterial({ color: "#121316", metalness: 0.55, roughness: 0.5 });
    const chrome = new THREE.MeshStandardMaterial({ color: "#8b8f96", metalness: 0.95, roughness: 0.28 });
    const cloth = new THREE.MeshStandardMaterial({ color: "#1c1a1a", roughness: 0.95 });
    const timber = new THREE.MeshStandardMaterial({ color: "#3a2414", roughness: 0.7 });
    const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, p: [number, number, number], r: [number, number, number] = [0, 0, 0]) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(...p);
      m.rotation.set(...r);
      parent.add(m);
      return m;
    };
    const rod = (parent: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, radius: number, mat: THREE.Material) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, a.distanceTo(b), 10), mat);
      m.position.copy(a).lerp(b, 0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      parent.add(m);
    };
    const stand = (x: number, z: number, height: number) => {
      const g = new THREE.Group();
      g.position.set(x, FLOOR, z);
      rod(g, new THREE.Vector3(0, 0.25, 0), new THREE.Vector3(0, height, 0), 0.03, chrome);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.5;
        rod(g, new THREE.Vector3(0, 0.62, 0), new THREE.Vector3(Math.cos(a) * 0.62, 0.02, Math.sin(a) * 0.62), 0.022, chrome);
      }
      add(g, new THREE.CylinderGeometry(0.05, 0.05, 0.12, 12), black, [0, height * 0.55, 0]);
      root.add(g);
      return g;
    };
    /** A Fresnel head with barn doors, aimed at a point. */
    const head = (at: THREE.Vector3, aim: THREE.Vector3, size: number) => {
      const g = new THREE.Group();
      g.position.copy(at);
      g.lookAt(aim);
      add(g, new THREE.CylinderGeometry(size, size * 0.86, size * 1.7, 28), black, [0, 0, -size * 0.85], [Math.PI / 2, 0, 0]);
      add(g, new THREE.TorusGeometry(size * 1.02, size * 0.07, 10, 36), black, [0, 0, 0]);
      for (let i = 0; i < 5; i++) add(g, new THREE.BoxGeometry(size * 1.7, size * 0.05, size * 0.1), black, [0, size * 0.86, -size * (0.4 + i * 0.24)]);
      for (let i = 0; i < 4; i++) {
        const door = new THREE.Group();
        door.rotation.z = (i * Math.PI) / 2;
        add(door, new THREE.BoxGeometry(size * 1.8, size * 0.02, size * 1.05), black, [0, size * 1.42, size * 0.42], [-0.55, 0, 0]);
        g.add(door);
      }
      add(g, new THREE.TorusGeometry(size * 1.25, size * 0.05, 8, 24, Math.PI), chrome, [0, -size * 0.1, -size * 0.8], [0, 0, Math.PI]);
      root.add(g);
      return g;
    };
    stand(KEY.x, KEY.z, KEY.y - FLOOR - 0.4);
    head(KEY, new THREE.Vector3(0, 0, 0), 0.34);
    stand(-5.2, 1.2, 3.6);
    head(new THREE.Vector3(-5.2, 1.75, 1.2), new THREE.Vector3(0, 0.2, 0), 0.26);
    stand(3.9, -4.4, 3.9);
    head(new THREE.Vector3(3.9, 2.05, -4.4), new THREE.Vector3(0, 0.2, 0), 0.26);
    // Softbox on a boom, over the bench.
    const box = stand(4.4, 2.6, 3.5);
    rod(box, new THREE.Vector3(0, 3.5, 0), new THREE.Vector3(-1.5, 4.0, -0.9), 0.025, chrome);
    // The camera that is shooting all this, on its tripod.
    const cam = new THREE.Group();
    cam.position.set(-0.9, FLOOR, -4.5);
    cam.rotation.y = 0.2;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.3;
      rod(cam, new THREE.Vector3(0, 1.75, 0), new THREE.Vector3(Math.cos(a) * 0.75, 0, Math.sin(a) * 0.75), 0.035, timber);
    }
    add(cam, new THREE.BoxGeometry(0.42, 0.46, 0.8), black, [0, 2.1, 0]);
    add(cam, new THREE.CylinderGeometry(0.3, 0.3, 0.16, 28), black, [0, 2.62, -0.2], [0, 0, Math.PI / 2]);
    add(cam, new THREE.CylinderGeometry(0.3, 0.3, 0.16, 28), black, [0, 2.62, 0.38], [0, 0, Math.PI / 2]);
    add(cam, new THREE.CylinderGeometry(0.13, 0.16, 0.42, 24), black, [0, 2.12, 0.6], [Math.PI / 2, 0, 0]);
    add(cam, new THREE.BoxGeometry(0.5, 0.34, 0.03), black, [0, 2.18, 0.86], [-0.25, 0, 0]);
    root.add(cam);
    // Director's chair.
    const chair = new THREE.Group();
    chair.position.set(-3.9, FLOOR, -0.6);
    chair.rotation.y = 1.15;
    for (const s of [-1, 1]) {
      rod(chair, new THREE.Vector3(-0.42, 0, s * 0.36), new THREE.Vector3(0.42, 1.0, s * 0.36), 0.028, timber);
      rod(chair, new THREE.Vector3(0.42, 0, s * 0.36), new THREE.Vector3(-0.42, 1.0, s * 0.36), 0.028, timber);
      rod(chair, new THREE.Vector3(-0.42, 1.0, s * 0.36), new THREE.Vector3(-0.46, 2.05, s * 0.36), 0.028, timber);
      add(chair, new THREE.BoxGeometry(0.98, 0.05, 0.09), timber, [0, 1.42, s * 0.38]);
    }
    add(chair, new THREE.BoxGeometry(0.86, 0.03, 0.74), cloth, [0, 1.02, 0]);
    add(chair, new THREE.BoxGeometry(0.03, 0.4, 0.82), cloth, [-0.46, 1.86, 0]);
    root.add(chair);
    // Flight cases and a flag, to break the wall up.
    for (const [x, z, h, r] of [[-5.6, -2.6, 0.9, 0.4], [-5.4, -3.7, 1.5, 0.9], [1.6, -6.0, 1.1, 0.1], [2.8, -5.8, 0.7, 0.3], [5.6, 0.2, 1.2, 1.4], [4.9, 4.4, 1.0, 0.8], [-3.0, 5.4, 1.2, 0.2], [0.6, 6.1, 0.9, 0.1]] as const) {
      const g = new THREE.Group();
      g.position.set(x, FLOOR + h / 2, z);
      g.rotation.y = r;
      add(g, new THREE.BoxGeometry(1.1, h, 0.75), cloth, [0, 0, 0]);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(g, new THREE.BoxGeometry(0.05, h + 0.02, 0.05), chrome, [sx * 0.54, 0, sz * 0.36]);
      root.add(g);
    }
    const flag = stand(-1.9, -5.4, 4.2);
    add(flag, new THREE.BoxGeometry(1.3, 0.9, 0.02), cloth, [0.7, 3.7, 0]);
    bake(root, "studio-gear");
    root.traverse((n) => {
      n.castShadow = false;
      n.receiveShadow = false;
    });
    return root;
  }, []);
  const facing = useMemo(() => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), KEY.clone().negate().normalize()), []);
  // Bulbs along the back wall: out of focus they turn into discs of light.
  const bulbs = useMemo(() => {
    const list: [number, number, number][] = [];
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * Math.PI * 2;
      list.push([Math.cos(a) * 6.9, 1.75 + Math.sin(i * 1.9) * 0.14 - Math.abs(Math.sin(i * 0.55)) * 0.35, Math.sin(a) * 6.9]);
    }
    const m = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 10, 10), undefined, list.length);
    const o = new THREE.Object3D();
    list.forEach((p, i) => {
      o.position.set(...p);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    return m;
  }, []);
  useFrame(({ clock }) => {
    const h = house.current;
    lens.current?.color.setRGB(16 * h, 11.5 * h, 7 * h);
    const flicker = 1 + Math.sin(clock.elapsedTime * 1.3) * 0.04;
    small.current?.color.setRGB(7 * h * flicker, 3.9 * h * flicker, 1.5 * h * flicker);
  });
  return (
    <group>
      <primitive object={group} />
      <group position={KEY} quaternion={facing}>
        <mesh position={[0, 0, 0.01]}>
          <circleGeometry args={[0.3, 32]} />
          <meshBasicMaterial ref={lens} toneMapped={false} fog={false} />
        </mesh>
      </group>
      <primitive object={bulbs}>
        <meshBasicMaterial ref={small} attach="material" toneMapped={false} fog={false} />
      </primitive>
    </group>
  );
}

const BEAM_VERT = /* glsl */ `
varying vec3 vNormal2; varying vec3 vView; varying float vAlong; varying vec3 vWorld;
void main(){
  vAlong = uv.y; vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz;
  vNormal2 = normalize(mat3(modelMatrix) * normal); vView = normalize(cameraPosition - w.xyz);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const BEAM_FRAG = /* glsl */ `
varying vec3 vNormal2; varying vec3 vView; varying float vAlong; varying vec3 vWorld;
uniform float time; uniform float level; uniform vec3 tint;
float hash(vec3 p){ p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(hash(i), hash(i+vec3(1,0,0)), f.x), mix(hash(i+vec3(0,1,0)), hash(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i+vec3(0,0,1)), hash(i+vec3(1,0,1)), f.x), mix(hash(i+vec3(0,1,1)), hash(i+vec3(1,1,1)), f.x), f.y), f.z); }
void main(){
  // Thick where the eye looks through the middle of the cone, nothing at its rim.
  float core = pow(abs(dot(normalize(vNormal2), normalize(vView))), 2.6);
  float haze = 0.55 + 0.75 * noise(vWorld * 1.5 + vec3(time * 0.09, -time * 0.05, time * 0.06)) * noise(vWorld * 3.7 - time * 0.07);
  float along = smoothstep(0.0, 0.42, vAlong) * mix(0.55, 1.0, vAlong);
  gl_FragColor = vec4(tint * core * haze * along * level, 1.0);
}`;

/** Light you can see: the key lamp's beam, in the haze every film set is filled with. */
function Beam() {
  const house = useHouseLights();
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: BEAM_VERT,
        fragmentShader: BEAM_FRAG,
        uniforms: { time: { value: 0 }, level: { value: 0 }, tint: { value: new THREE.Color("#ffc68a") } },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    [],
  );
  const mesh = useMemo(() => {
    const aim = new THREE.Vector3(0.25, TOP, 0.15);
    const length = KEY.distanceTo(aim);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 1.55, length, 56, 1, true), material);
    m.position.copy(KEY).lerp(aim, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), KEY.clone().sub(aim).normalize());
    m.raycast = () => undefined;
    m.renderOrder = 5;
    return m;
  }, [material]);
  useFrame(({ clock }) => {
    material.uniforms.time!.value = clock.elapsedTime;
    material.uniforms.level!.value = 0.085 * house.current;
  });
  return <primitive object={mesh} />;
}

const DUST_VERT = /* glsl */ `
attribute vec3 seed; uniform float time; uniform float pixel; uniform vec3 lamp; uniform vec3 aim; varying float vGlow;
void main(){
  vec3 p = position + vec3(sin(time * 0.11 * (0.5 + seed.x) + seed.y * 40.0), sin(time * 0.07 + seed.z * 30.0) * 0.6, cos(time * 0.09 * (0.5 + seed.z) + seed.x * 40.0)) * 0.35;
  p.y = mod(p.y - time * 0.012 * (0.4 + seed.y), 2.4);
  // Lit only inside the beam: distance from its axis, against its radius there.
  vec3 w = (modelMatrix * vec4(p, 1.0)).xyz; vec3 d = aim - lamp; float k = clamp(dot(w - lamp, d) / dot(d, d), 0.0, 1.0);
  float off = length(w - (lamp + d * k)) / mix(0.3, 1.55, k);
  vGlow = (0.10 + 0.95 * smoothstep(1.0, 0.35, off)) * (0.55 + 0.45 * sin(time * (0.6 + seed.x) + seed.y * 60.0));
  vec4 mv = viewMatrix * vec4(w, 1.0); gl_Position = projectionMatrix * mv;
  gl_PointSize = pixel * (0.0032 + 0.0052 * seed.z * seed.z) / -mv.z;
}`;
const DUST_FRAG = /* glsl */ `
varying float vGlow; uniform float level;
void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.0, r); gl_FragColor = vec4(vec3(1.0, 0.82, 0.62) * a * a * vGlow * level, 1.0); }`;

/** Motes adrift over the bench. They only show where the beam finds them. */
function Dust({ count }: { count: number }) {
  const house = useHouseLights();
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);
  const points = useMemo(() => {
    const at = new Float32Array(count * 3);
    const seed = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      at.set([(Math.random() - 0.5) * 5, Math.random() * 2.4, (Math.random() - 0.5) * 4], i * 3);
      seed.set([Math.random(), Math.random(), Math.random()], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(at, 3));
    geo.setAttribute("seed", new THREE.BufferAttribute(seed, 3));
    const mat = new THREE.ShaderMaterial({
      vertexShader: DUST_VERT,
      fragmentShader: DUST_FRAG,
      uniforms: { time: { value: 0 }, pixel: { value: 1 }, level: { value: 0 }, lamp: { value: KEY.clone() }, aim: { value: new THREE.Vector3(0.25, TOP, 0.15) } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const p = new THREE.Points(geo, mat);
    p.position.y = TOP;
    p.frustumCulled = false;
    p.raycast = () => undefined;
    return p;
  }, [count]);
  useFrame(({ clock }) => {
    const u = (points.material as THREE.ShaderMaterial).uniforms;
    u.time!.value = clock.elapsedTime;
    u.pixel!.value = size.height * dpr * 1.63;
    u.level!.value = 1.5 * house.current;
  });
  return <primitive object={points} />;
}

/** The clapperboard, leaning at the back of the bench. */
function Slate() {
  const board = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 1024;
    c.height = 700;
    const g = c.getContext("2d")!;
    g.fillStyle = "#15161a";
    g.fillRect(0, 0, 1024, 700);
    // Chalk dust.
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(255,255,255,${Math.random() * 0.035})`;
      g.fillRect(Math.random() * 1024, Math.random() * 700, Math.random() * 90, 1 + Math.random() * 2);
    }
    g.strokeStyle = "#d8d4ca";
    g.lineWidth = 4;
    for (const y of [250, 440]) {
      g.beginPath();
      g.moveTo(30, y);
      g.lineTo(994, y);
      g.stroke();
    }
    for (const x of [350, 674]) {
      g.beginPath();
      g.moveTo(x, 250);
      g.lineTo(x, 440);
      g.stroke();
    }
    g.fillStyle = "#f1ece0";
    g.font = '600 150px "Oswald Variable", sans-serif';
    g.fillText("ULTIMO TAGLIO", 40, 190);
    g.font = '500 34px "IBM Plex Mono", monospace';
    g.fillStyle = "#a8a49a";
    [t("SCENA"), t("CIAK"), "ROLL"].forEach((w, i) => g.fillText(w, 40 + i * 324, 292));
    g.fillStyle = "#f1ece0";
    g.font = '600 110px "IBM Plex Mono", monospace';
    ["12", "1", "A7"].forEach((w, i) => g.fillText(w, 40 + i * 324, 408));
    g.font = '500 44px "IBM Plex Mono", monospace';
    g.fillStyle = "#ffb020";
    g.fillText(t("SCENA  ·  COPIONE"), 40, 540);
    const face = new THREE.CanvasTexture(c);
    face.colorSpace = THREE.SRGBColorSpace;
    face.anisotropy = 8;
    const s = document.createElement("canvas");
    s.width = 512;
    s.height = 64;
    const k = s.getContext("2d")!;
    k.fillStyle = "#e9e4d8";
    k.fillRect(0, 0, 512, 64);
    k.fillStyle = "#141414";
    for (let i = -1; i < 8; i++) {
      k.beginPath();
      k.moveTo(i * 72, 64);
      k.lineTo(i * 72 + 36, 64);
      k.lineTo(i * 72 + 72, 0);
      k.lineTo(i * 72 + 36, 0);
      k.fill();
    }
    const stripes = new THREE.CanvasTexture(s);
    stripes.colorSpace = THREE.SRGBColorSpace;
    return { face, stripes };
  }, []);
  return (
    <group position={[1.62, TOP + 0.262, -0.98]} rotation={[-0.2, -0.42, 0]}>
      <RoundedBox args={[0.78, 0.52, 0.03]} radius={0.008} castShadow receiveShadow>
        <meshStandardMaterial color="#1b1c20" roughness={0.6} />
      </RoundedBox>
      <mesh position={[0, 0, 0.0155]} receiveShadow>
        <planeGeometry args={[0.76, 0.5]} />
        <meshStandardMaterial map={board.face} roughness={0.72} />
      </mesh>
      <group position={[-0.39, 0.29, 0]}>
        <mesh position={[0.39, -0.006, 0]} castShadow>
          <boxGeometry args={[0.78, 0.05, 0.034]} />
          <meshStandardMaterial map={board.stripes} roughness={0.5} />
        </mesh>
        <group rotation={[0, 0, 0.3]}>
          <mesh position={[0.39, 0.03, 0]} castShadow>
            <boxGeometry args={[0.78, 0.05, 0.034]} />
            <meshStandardMaterial map={board.stripes} roughness={0.5} />
          </mesh>
        </group>
      </group>
    </group>
  );
}
