import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { MeshBVH, acceleratedRaycast } from "three-mesh-bvh";

/**
 * Generated models arrive as dozens of small meshes sharing one material. Drawn one by one,
 * and once more per shadow map, they cost far more in draw calls than in triangles. Whatever
 * neither moves nor lights up is merged into a single mesh, with a tree over its triangles so
 * that pointing at it stays cheap.
 */
const cache = new Map<string, THREE.BufferGeometry>();

function selfOrAncestor(node: THREE.Object3D, root: THREE.Object3D, test: (n: THREE.Object3D) => boolean): boolean {
  for (let o: THREE.Object3D | null = node; o && o !== root; o = o.parent) if (test(o)) return true;
  return false;
}

/**
 * Merges the meshes under `root` that `skip` does not claim, one result per material, and
 * hangs them on `root`. `key` names the outcome: the same model merged the same way is
 * worked out once per session. Returns the merged meshes.
 */
export function bake(root: THREE.Object3D, key: string, skip: (node: THREE.Object3D) => boolean = () => false): THREE.Mesh[] {
  root.updateMatrixWorld(true);
  const inverse = root.matrixWorld.clone().invert();
  const groups = new Map<string, { material: THREE.Material; meshes: THREE.Mesh[] }>();
  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material) || selfOrAncestor(mesh, root, skip)) return;
    const group = groups.get(mesh.material.uuid) ?? { material: mesh.material, meshes: [] };
    group.meshes.push(mesh);
    groups.set(mesh.material.uuid, group);
  });
  const out: THREE.Mesh[] = [];
  let n = 0;
  for (const { material, meshes } of groups.values()) {
    const id = `${key}#${n++}`;
    let geometry = cache.get(id) ?? null;
    if (!geometry) {
      const parts = meshes.map((m) => m.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, m.matrixWorld)));
      geometry = mergeGeometries(parts, false) as THREE.BufferGeometry | null;
      for (const p of parts) p.dispose();
      // Parts that do not agree on their attributes stay as they came.
      if (!geometry) continue;
      geometry.boundsTree = new MeshBVH(geometry);
      cache.set(id, geometry);
    }
    for (const m of meshes) m.removeFromParent();
    const merged = new THREE.Mesh(geometry, material);
    merged.name = "Baked";
    merged.castShadow = true;
    merged.receiveShadow = true;
    merged.raycast = acceleratedRaycast;
    root.add(merged);
    out.push(merged);
  }
  return out;
}
