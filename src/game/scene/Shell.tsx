import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { bake } from "./bake";
import type { Archetype } from "../types";

const url = (file: string) => `${import.meta.env.BASE_URL}models/${file}.glb`;

/** Height of the module floor in bench space: every shell is fitted so its deck lands here. */
const FLOOR_Y = 0.03;
/** Half extents the deck is stretched to, so the module slots fit inside any shell. */
const DECK = { halfX: 0.98, halfZ: 0.8, centerZ: -0.02 };

/** A generated shell as measured in its own file: the numbers the fit is worked out from. */
interface ShellSpec {
  file: string;
  /** Node that swings open; everything under it turns about the hinge line. */
  lid: string;
  /** Nodes that came with the model but are not part of the prop (a table, a ground slab). */
  drop?: RegExp;
  /** Panes: the texture pass bakes them opaque, so they get real glass here. */
  glass: RegExp;
  /** Meshes x-ray leaves solid. */
  keep: RegExp;
  deck: { y: number; halfX: number; halfZ: number; centerZ: number };
  /** Hinge line: height and depth, model space. It runs along X. */
  hinge: { y: number; z: number };
  /** Outer faces of the shell and the vertical band on its front where posts and plate can sit. */
  front: number;
  back: number;
  side: number;
  band: { low: number; high: number };
  bottom: number;
  latchX: number;
  /** Where the engraved plate goes: riveted upright to the front band, or lying on the table before it. */
  plate: "front" | "table";
  /** How far below the band the plate hangs, bench units, when the band is too thin to carry it. */
  plateDrop?: number;
  /** Half the gap between the two microswitch posts, bench units. */
  postX?: number;
  /** Overrides, in bench space, for shells whose front is not a plain wall with the catches on it. */
  plateAt?: { position: [number, number, number]; upright: boolean };
  posts?: { x: number; y: number; z: number; upright: boolean };
  latch?: { y: number; z: number };
  /** UV digit places for shells whose walls are not flat boxes, bench space. Deck spot is added by the scene. */
  uv?: { position: [number, number, number]; rotation: [number, number, number] }[];
}

const SPECS: Partial<Record<Archetype, ShellSpec>> = {
  valigetta: {
    file: "valigetta",
    lid: "Windowed_Lid_Group",
    drop: /Table_Surface/,
    glass: /glass/i,
    keep: /floor/i,
    deck: { y: 0.1, halfX: 0.595, halfZ: 0.507, centerZ: 0 },
    hinge: { y: 0.24, z: -0.542 },
    front: 0.534,
    back: -0.534,
    side: 0.622,
    band: { low: 0.073, high: 0.24 },
    bottom: 0.073,
    latchX: 0.41,
    plate: "front",
  },
  // A capsule in a cradle: the deck sits flush with a thin flange, the trough hangs below it,
  // and the canopy is half a tube. Fitted, it stands 0.85 above whatever it rests on.
  cilindro: {
    file: "cilindro",
    lid: "Hinged_Canopy_Group",
    glass: /Canopy_Glass/,
    keep: /^Deck/,
    deck: { y: 0.684, halfX: 0.823, halfZ: 0.624, centerZ: 0 },
    hinge: { y: 0.7, z: -0.755 },
    front: 0.748,
    back: -0.748,
    side: 0.922,
    band: { low: 0.626, high: 0.677 },
    bottom: 0,
    latchX: 0.53,
    plate: "front",
    plateDrop: 0.19,
    postX: 0.34,
    uv: [
      { position: [1.11, -0.334, -0.1], rotation: [0, Math.PI / 2, 0] },
      { position: [-1.11, -0.334, 0.1], rotation: [0, -Math.PI / 2, 0] },
      { position: [0.3, -0.334, -0.83], rotation: [0, Math.PI, 0] },
    ],
  },
  // A desk console: the hood covers the back two thirds of the deck and leaves a shelf in front,
  // which is where the plate lies and the microswitch posts stand. The fit is taken from the
  // area under the hood, not from the whole deck.
  console: {
    file: "console",
    lid: "Glazed_Hood_Group",
    glass: /Hood_Glass/,
    keep: /^Deck/,
    deck: { y: 0.271, halfX: 0.93, halfZ: 0.59, centerZ: -0.2385 },
    hinge: { y: 0.275, z: -0.866 },
    front: 0.849,
    back: -0.849,
    side: 1,
    band: { low: 0.006, high: 0.265 },
    bottom: 0,
    latchX: 0.616,
    plate: "front",
    plateAt: { position: [0, 0.031, 1.16], upright: false },
    posts: { x: 0.4, y: 0.068, z: 0.93, upright: true },
    latch: { y: 0.13, z: 0.84 },
  },
};

/** A shell fitted to the bench: scale, offset and the landmarks the rest of the scene hangs things on. */
export interface ShellFit {
  spec: ShellSpec;
  scale: [number, number, number];
  offset: [number, number, number];
  hinge: THREE.Vector3;
  frontZ: number;
  backZ: number;
  sideX: number;
  wallMidY: number;
  wallHeight: number;
  latchX: number;
  /** Underside of the shell, bench space: what rests on the table. */
  bottomY: number;
  /** Where the engraved plate sits and whether it stands against a wall or lies flat. */
  plate: { position: [number, number, number]; upright: boolean };
  /** One microswitch post; the other mirrors it across X. Upright posts stand, the others point forward. */
  posts: { x: number; y: number; z: number; upright: boolean };
  /** Centre of the clickable area over one catch; the other mirrors it. */
  latch: { x: number; y: number; z: number };
  uv?: ShellSpec["uv"];
}

function fit(spec: ShellSpec): ShellFit {
  // The deck is stretched to host the module slots. Y and Z share one factor so the lid,
  // which swings about X, keeps its shape while it opens.
  const sx = DECK.halfX / spec.deck.halfX;
  const syz = DECK.halfZ / spec.deck.halfZ;
  const oy = FLOOR_Y - spec.deck.y * syz;
  const oz = DECK.centerZ - spec.deck.centerZ * syz;
  const frontZ = spec.front * syz + oz;
  const wallMidY = ((spec.band.low + spec.band.high) / 2) * syz + oy;
  const bottomY = spec.bottom * syz + oy;
  return {
    spec,
    scale: [sx, syz, syz],
    offset: [0, oy, oz],
    hinge: new THREE.Vector3(0, spec.hinge.y, spec.hinge.z),
    frontZ: spec.front * syz + oz,
    backZ: spec.back * syz + oz,
    sideX: spec.side * sx,
    wallMidY: ((spec.band.low + spec.band.high) / 2) * syz + oy,
    wallHeight: (spec.band.high - spec.band.low) * syz,
    latchX: spec.latchX * sx,
    bottomY,
    plate:
      spec.plateAt ??
      (spec.plate === "front"
        ? { position: [0, wallMidY - (spec.plateDrop ?? 0), frontZ - 0.018], upright: true }
        : { position: [0, bottomY, frontZ + 0.24], upright: false }),
    posts: spec.posts ?? { x: spec.postX ?? 0.545, y: wallMidY, z: frontZ + 0.04, upright: false },
    latch: { x: spec.latchX * sx, y: spec.latch?.y ?? wallMidY + 0.06, z: spec.latch?.z ?? frontZ + 0.03 },
    uv: spec.uv,
  };
}

export const SHELLS: Partial<Record<Archetype, ShellFit>> = Object.fromEntries(
  Object.entries(SPECS).map(([id, spec]) => [id, fit(spec)]),
);

let film: THREE.ShaderMaterial | null = null;
/** One plate for every shell: additive, no depth, density from the angle of the surface. */
function radiograph(): THREE.ShaderMaterial {
  film ??= new THREE.ShaderMaterial({
    vertexShader: `varying vec3 vN; varying vec3 vV; varying float vY; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); vY = w.y; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vN; varying vec3 vV; varying float vY; void main(){ float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2); float line = 0.85 + 0.15 * sin(vY * 420.0); gl_FragColor = vec4(vec3(0.16, 0.62, 0.86) * (0.035 + rim * 0.6) * line, 1.0); }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  return film;
}

let smears: THREE.CanvasTexture | null = null;
/** Where hands have been: the pane is clean until the light rakes across it. */
function smudges(): THREE.CanvasTexture {
  if (smears) return smears;
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  g.fillStyle = "rgb(0,40,0)";
  g.fillRect(0, 0, 512, 512);
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 70; i++) {
    const x = rnd() * 512;
    const y = rnd() * 512;
    const r = 14 + rnd() * 60;
    const blot = g.createRadialGradient(x, y, 0, x, y, r);
    blot.addColorStop(0, `rgba(0,${150 + rnd() * 105},0,${0.12 + rnd() * 0.25})`);
    blot.addColorStop(1, "rgba(0,255,0,0)");
    g.fillStyle = blot;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  g.lineCap = "round";
  for (let i = 0; i < 46; i++) {
    g.strokeStyle = `rgba(0,255,0,${0.06 + rnd() * 0.12})`;
    g.lineWidth = 1 + rnd() * 7;
    const x = rnd() * 512;
    const y = rnd() * 512;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + (rnd() - 0.5) * 160, y + (rnd() - 0.5) * 60, x + (rnd() - 0.5) * 260, y + (rnd() - 0.5) * 150);
    g.stroke();
  }
  smears = new THREE.CanvasTexture(c);
  return smears;
}

export function ShellModel({ fit: shell, open, xray }: { fit: ShellFit; open: boolean; xray: boolean }) {
  const { spec } = shell;
  const { scene } = useGLTF(url(spec.file));
  const { root, pivot, shellMats, veiled } = useMemo(() => {
    const root = scene.clone(true);
    const doomed: THREE.Object3D[] = [];
    const shellMats: THREE.Material[] = [];
    const veiled: THREE.Mesh[] = [];
    root.traverse((node) => {
      if (spec.drop?.test(node.name)) doomed.push(node);
    });
    for (const node of doomed) node.removeFromParent();
    // Three merged meshes besides the panes: the lid, what x-ray fades, and what it leaves solid.
    const pane = (node: THREE.Object3D) => spec.glass.test(node.name) && (node as THREE.Mesh).isMesh;
    const solid = (node: THREE.Object3D) => spec.keep.test(node.name) && (node as THREE.Mesh).isMesh;
    const lid = root.getObjectByName(spec.lid);
    const faded = new Set<THREE.Mesh>();
    if (lid) for (const m of bake(lid, `${spec.file}|lid`, pane)) faded.add(m);
    for (const m of bake(root, `${spec.file}|body`, (n) => n === lid || pane(n) || solid(n))) faded.add(m);
    root.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      if (pane(mesh)) {
        mesh.castShadow = false;
        mesh.material = new THREE.MeshPhysicalMaterial({
          color: "#a9c4cf",
          transparent: true,
          opacity: 0.07,
          roughness: 0.06,
          roughnessMap: smudges(),
          metalness: 0,
          clearcoat: 1,
          clearcoatRoughness: 0.03,
          envMapIntensity: 1.5,
          specularIntensity: 1,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        mesh.renderOrder = 3;
        shellMats.push(mesh.material);
        return;
      }
      // Own copies: x-ray fades them, and the cache hands the same material to every clone.
      const copy = (m: THREE.Material) => {
        const c = m.clone();
        if (faded.has(mesh)) {
          shellMats.push(c);
          veiled.push(mesh);
        }
        return c;
      };
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(copy) : copy(mesh.material);
    });
    root.updateMatrixWorld(true);
    const pivot = new THREE.Group();
    pivot.position.copy(shell.hinge);
    root.add(pivot);
    pivot.updateMatrixWorld(true);
    if (lid) pivot.attach(lid);
    return { root, pivot, shellMats, veiled: veiled.map((mesh) => ({ mesh, solid: mesh.material as THREE.Material })) };
  }, [scene, spec, shell.hinge]);

  // X-ray: hide and metal give way to a radiograph, bright where the eye grazes a surface.
  useEffect(() => {
    for (const { mesh, solid } of veiled) {
      mesh.material = xray ? radiograph() : solid;
      mesh.castShadow = !xray;
      mesh.renderOrder = xray ? 4 : 0;
    }
  }, [veiled, xray]);
  useEffect(() => () => shellMats.forEach((m) => m.dispose()), [shellMats]);

  const anim = useRef(0);
  useFrame((_, delta) => {
    const d = Math.min(delta, 0.1);
    anim.current += ((open ? 1 : 0) - anim.current) * Math.min(1, d * 4.5);
    pivot.rotation.x = -anim.current * 1.95;
  });

  return <primitive object={root} scale={shell.scale} position={shell.offset} />;
}

for (const spec of Object.values(SPECS)) useGLTF.preload(url(spec.file));
