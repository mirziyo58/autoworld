import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

const X_AXIS = new THREE.Vector3(1, 0, 0);
const Y_AXIS = new THREE.Vector3(0, 1, 0);

/** Straighten baked pre-steered GLB wheels in car space (+Z forward) */
export function straightenGLBWheels(holder: THREE.Object3D) {
  holder.updateMatrixWorld(true);
  const visited = new Set<THREE.Object3D>();
  holder.traverse((o) => {
    if (!/wheel|tire|tyre|rim/i.test(o.name) || /steer|spare|well|arch|cover|brake|caliper|disc/i.test(o.name)) return;
    let p: THREE.Object3D | null = o.parent;
    while (p) {
      if (visited.has(p)) return;
      p = p.parent;
    }
    visited.add(o);
    const box = new THREE.Box3();
    const q = new THREE.Vector3();
    o.traverse((ch) => {
      const m = ch as THREE.Mesh;
      if (m.isMesh && !/caliper|brakepad|brake_pad/i.test(ch.name)) box.expandByObject(ch);
    });
    if (box.isEmpty()) return;
    const centerWorld = box.getCenter(q);
    const wq = new THREE.Quaternion();
    o.getWorldQuaternion(wq);
    const ax = X_AXIS.clone().applyQuaternion(wq);
    const yaw = ax.x >= 0 ? Math.atan2(ax.z, ax.x) : Math.atan2(-ax.z, -ax.x);
    if (Math.abs(yaw) < 0.02) return;
    const parent = o.parent;
    if (!parent) return;
    const pivot = new THREE.Object3D();
    pivot.position.copy(parent.worldToLocal(centerWorld.clone()));
    parent.add(pivot);
    pivot.updateMatrixWorld(true);
    pivot.attach(o);
    pivot.rotation.y = yaw;
    pivot.updateMatrixWorld(true);
  });
}

/** clone a vehicle GLB and fit it to a target length: +Z forward, wheels on the ground, centred */
export function fitVehicleModel(gltf: GLTF, length: number, rotateY = 0, cloneMaterials = false) {
  const clone = gltf.scene.clone(true);
  if (cloneMaterials) {
    clone.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.material = Array.isArray(m.material) ? m.material.map((x) => x.clone()) : m.material.clone();
    });
  }
  const size = new THREE.Box3().setFromObject(clone).getSize(new THREE.Vector3());
  clone.rotation.y = (size.z >= size.x ? 0 : Math.PI / 2) + rotateY;
  const holder = new THREE.Group();
  holder.add(clone);
  holder.updateMatrixWorld(true);
  straightenGLBWheels(holder);
  const b = new THREE.Box3().setFromObject(holder);
  const k = length / Math.max(b.max.x - b.min.x, b.max.z - b.min.z);
  holder.scale.setScalar(k);
  holder.position.set(-((b.min.x + b.max.x) / 2) * k, -b.min.y * k, -((b.min.z + b.max.z) / 2) * k);
  holder.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });
  const outer = new THREE.Group();
  outer.add(holder);
  return outer;
}

/** paint-coloured materials of a GLB (names containing body / paint / carpaint) */
export function paintMaterials(root: THREE.Object3D) {
  const out: THREE.MeshStandardMaterial[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
      if (/body|paint|carpaint|exterior/i.test(mat.name + ' ' + o.name) && (mat as THREE.MeshStandardMaterial).color) out.push(mat as THREE.MeshStandardMaterial);
    }
  });
  return out;
}

export { Y_AXIS };
