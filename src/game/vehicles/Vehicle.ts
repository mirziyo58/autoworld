import { RIDE } from '@/systems/vehicles/tuning';
import * as THREE from 'three';
import type { OwnedVehicle, VehicleSpec } from '@/types';
import { VEHICLE_MAP, WHEEL_STYLES, TINT_LEVELS } from '@/config/vehicles';
import type { TextureLib } from '@/game/world/textures';
import type { CollisionWorld } from '@/game/physics/collision';
import { groundHeight } from '@/game/world/cityLayout';
import { buildVehicleModel, type VehicleModel } from './vehicleModel';
import { VehiclePhysics, type DriveInput, type Obstacle } from './VehiclePhysics';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

const IDLE: DriveInput = { throttle: 0, brake: 0, steer: 0, handbrake: true };

interface Lamp { m: THREE.MeshStandardMaterial; base: number }
interface GLBRig {
  root: THREE.Object3D;
  wheels: { steer: THREE.Object3D; spin: THREE.Object3D; front: boolean }[];
  paint: THREE.MeshStandardMaterial[];
  lamps: { head: Lamp[]; brake: Lamp[]; left: Lamp[]; right: Lamp[] };
  doors: { node: THREE.Object3D; base: THREE.Quaternion; axis: THREE.Vector3; sign: number; side: 1 | -1 }[];
  wheel: { node: THREE.Object3D; base: THREE.Quaternion; sign: number } | null;
}
const Q = new THREE.Quaternion();
const X_AXIS = new THREE.Vector3(1, 0, 0);
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const Z_AXIS = new THREE.Vector3(0, 0, 1);

function splitBySide(mesh: THREE.Mesh, carInv: THREE.Matrix4): [THREE.Mesh, THREE.Mesh] | null {
  const g = mesh.geometry;
  const pos = g.attributes.position;
  if (!pos) return null;
  const idx = g.index ? Array.from(g.index.array) : Array.from({ length: pos.count }, (_, i) => i);
  const m = new THREE.Matrix4().multiplyMatrices(carInv, mesh.matrixWorld);
  const v = new THREE.Vector3();
  const left: number[] = [], right: number[] = [];
  for (let t = 0; t < idx.length; t += 3) {
    let x = 0;
    for (let k = 0; k < 3; k++) x += v.fromBufferAttribute(pos, idx[t + k]).applyMatrix4(m).x;
    (x > 0 ? left : right).push(idx[t], idx[t + 1], idx[t + 2]);
  }
  if (!left.length || !right.length) return null;
  const half = (list: number[]) => {
    const h = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(g.attributes)) h.setAttribute(k, a);
    h.setIndex(list);
    const out = new THREE.Mesh(h, (mesh.material as THREE.Material).clone());
    out.position.copy(mesh.position);
    out.quaternion.copy(mesh.quaternion);
    out.scale.copy(mesh.scale);
    out.castShadow = mesh.castShadow;
    return out;
  };
  return [half(left), half(right)];
}

function isAncestor(a: THREE.Object3D, b: THREE.Object3D) {
  for (let p: THREE.Object3D | null = b.parent; p; p = p.parent) if (p === a) return true;
  return false;
}

/** Bounding box of a wheel node EXCLUDING brake calipers/pads so the hub centre sits squarely on the axle */
function wheelHubBox(node: THREE.Object3D): THREE.Box3 {
  const box = new THREE.Box3();
  node.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && !/caliper|brakepad|brake_pad/i.test(o.name)) box.expandByObject(o);
  });
  return box.isEmpty() ? new THREE.Box3().setFromObject(node) : box;
}

export class Vehicle {
  spec: VehicleSpec;
  physics: VehiclePhysics;
  model: VehicleModel;
  owned: OwnedVehicle;
  readonly group = new THREE.Group();
  private bodyY: number | null = null;
  lightsMode: 'auto' | 'on' | 'off' = 'auto';
  signal: 'none' | 'left' | 'right' | 'hazard' = 'none';
  private night = 0;
  borrowed = false;

  get isTwoWheeler() {
    return this.spec.body === 'bicycle' || this.spec.body === 'scooter';
  }

  get lightsOn() {
    return this.lightsMode === 'on' || (this.lightsMode === 'auto' && this.night > 0.35);
  }
  private visualKey = '';
  private glb: GLBRig | null = null;
  cockpit: { seat: THREE.Vector3; passenger: THREE.Vector3; eye: THREE.Vector3 } | null = null;
  private door = 0;
  private doorTarget = 0;
  setDoor(open: boolean) {
    this.doorTarget = this.isTwoWheeler ? 0 : open ? 1 : 0;
  }
  private glbSource: GLTF | null = null;

  constructor(owned: OwnedVehicle, private tex: TextureLib, private physical: boolean, private withSpot: boolean) {
    this.owned = owned;
    this.spec = VEHICLE_MAP[owned.specId];
    this.physics = new VehiclePhysics(this.spec, owned);
    this.model = this.makeModel(owned);
  }

  private keyOf(o: OwnedVehicle) {
    return [o.specId, o.color, o.wheels, o.tint, o.plate].join('|');
  }

  private makeModel(o: OwnedVehicle) {
    const m = buildVehicleModel(this.spec, o, this.tex, this.physical, this.withSpot);
    this.group.add(m.root);
    this.visualKey = this.keyOf(o);
    if (this.glbSource) this.attachGLB(m, this.glbSource);
    return m;
  }

  private glbRotate = 0;

  useGLB(gltf: GLTF, rotateY = 0) {
    this.glbRotate = rotateY;
    this.glbSource = gltf;
    this.attachGLB(this.model, gltf);
  }

  private attachGLB(m: VehicleModel, gltf: GLTF) {
    const root = gltf.scene.clone(true);
    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());
    const alongZ = size.z >= size.x;
    root.rotation.y = (alongZ ? 0 : Math.PI / 2) + this.glbRotate;
    const s = this.spec.dims.length / Math.max(size.x, size.z);
    root.scale.setScalar(s);
    const b2 = new THREE.Box3().setFromObject(root);
    root.position.set(-(b2.min.x + b2.max.x) / 2, -b2.min.y, -(b2.min.z + b2.max.z) / 2);
    const wheels: GLBRig['wheels'] = [];
    const paint: THREE.MeshStandardMaterial[] = [];
    const savedPos = m.root.position.clone(), savedRot = m.root.rotation.clone();
    const savedBody = { y: m.body.position.y, x: m.body.rotation.x, z: m.body.rotation.z };
    m.root.position.set(0, 0, 0);
    m.root.rotation.set(0, 0, 0);
    m.body.rotation.set(0, 0, 0);
    if (this.bodyY !== null) m.body.position.y = this.bodyY;
    m.root.add(root);
    m.root.updateMatrixWorld(true);

    const L = this.spec.dims.length;
    const rootBox = new THREE.Box3().setFromObject(root);
    const height = rootBox.max.y - rootBox.min.y;
    const wheelLike = (o: THREE.Object3D) => {
      const b = wheelHubBox(o);
      if (b.isEmpty()) return null;
      const sz = b.getSize(new THREE.Vector3());
      const c = m.root.worldToLocal(b.getCenter(new THREE.Vector3()));
      const dia = Math.max(sz.y, sz.z);
      const round = Math.abs(sz.y - sz.z) < dia * 0.35;
      const sized = dia > L * 0.1 && dia < L * 0.32;
      const low = c.y - rootBox.min.y < height * 0.45;
      return round && sized && low ? { c, dia } : null;
    };
    const named: THREE.Object3D[] = [];
    root.traverse((o) => {
      if (/wheel|tire|tyre|rim/i.test(o.name) && !/steer|spare|well|arch|cover|brake|caliper|disc/i.test(o.name) && !named.some((x) => isAncestor(x, o))) named.push(o);
    });
    const pickCorners = (list: THREE.Object3D[]) => {
      const best = new Map<string, { node: THREE.Object3D; c: THREE.Vector3; dia: number }>();
      for (const node of list) {
        const w = wheelLike(node);
        if (!w) continue;
        const key = `${w.c.z > 0 ? 'f' : 'r'}${w.c.x > 0 ? 'l' : 'r'}`;
        const cur = best.get(key);
        if (!cur || w.dia > cur.dia) best.set(key, { node, ...w });
      }
      return best;
    };
    let corners = pickCorners(named);
    if (corners.size < 4) {
      const meshes: THREE.Object3D[] = [];
      root.traverse((o) => (o as THREE.Mesh).isMesh && meshes.push(o));
      const byShape = pickCorners(meshes);
      if (byShape.size === 4) corners = byShape;
    }
    if (corners.size === 4) {
      for (const { node, c } of corners.values()) {
        // steer (yaw) → spin (axle X) → align (corrects any baked pre-steer on the GLB) → node
        const steer = new THREE.Object3D();
        steer.position.copy(c);
        m.root.add(steer);
        const spin = new THREE.Group();
        steer.add(spin);
        const align = new THREE.Group();
        spin.add(align);
        align.updateMatrixWorld(true);
        // measure node's baked local X axle in car space before attaching
        const wq = node.getWorldQuaternion(new THREE.Quaternion());
        const ax = X_AXIS.clone().applyQuaternion(wq);
        const bakedYaw = ax.x >= 0 ? Math.atan2(ax.z, ax.x) : Math.atan2(-ax.z, -ax.x);
        align.attach(node);
        if (Math.abs(bakedYaw) > 0.01) {
          align.rotation.y = bakedYaw;
          align.updateMatrixWorld(true);
        }
        // separate brake calipers after straightening so they remain straight and do not spin
        const fixed: THREE.Object3D[] = [];
        node.traverse((o) => { if (o !== node && /caliper|brakepad|brake_pad/i.test(o.name)) fixed.push(o); });
        for (const f of fixed) steer.attach(f);
        wheels.push({ steer, spin, front: c.z > 0 });
      }
    }

    const own = new Map<THREE.Material, THREE.MeshStandardMaterial>();
    const mine = (mat: THREE.Material) => { let c = own.get(mat); if (!c) own.set(mat, (c = mat.clone() as THREE.MeshStandardMaterial)); return c; };
    let paintNamed = false;
    root.traverse((o) => { const mesh = o as THREE.Mesh; if (mesh.isMesh) for (const mat of [mesh.material].flat()) if (/paint|carpaint/i.test(mat.name)) paintNamed = true; });
    const lamps: GLBRig['lamps'] = { head: [], brake: [], left: [], right: [] };
    const lamp = (mat: THREE.MeshStandardMaterial, fallback: string) => {
      if (mat.emissive.getHex() === 0) mat.emissive.set(fallback);
      return { m: mat, base: Math.max(1, mat.emissiveIntensity) };
    };
    const carInv = new THREE.Matrix4().copy(m.root.matrixWorld).invert();
    const signalMeshes: THREE.Mesh[] = [];
    const each = (fn: (o: THREE.Object3D) => void) => { root.traverse(fn); for (const w of wheels) w.steer.traverse(fn); };
    each((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      const mats = [mesh.material].flat();
      const next = mats.map((mat) => {
        const n = mat.name.toLowerCase();
        const isPaint = paintNamed ? /paint/.test(n) : /body|paint/.test(`${n} ${o.name.toLowerCase()}`);
        if (isPaint && (mat as THREE.MeshStandardMaterial).color) { const c = mine(mat); if (!paint.includes(c)) paint.push(c); return c; }
        if (/signal|indicator|blinker|turn/.test(n)) { signalMeshes.push(mesh); return mat; }
        if (/headl|head_l|headlamp/.test(n)) { const c = mine(mat); if (!lamps.head.some((x) => x.m === c)) lamps.head.push(lamp(c, '#e6f0ff')); return c; }
        if (/brake|tail|rearlight|rear_light/.test(n) && !/disc|pad|caliper/.test(n)) { const c = mine(mat); if (!lamps.brake.some((x) => x.m === c)) lamps.brake.push(lamp(c, '#ff1a10')); return c; }
        if (/glass|window|windshield/.test(n) && (mat as THREE.MeshStandardMaterial).transparent) { const c = mine(mat); c.opacity = TINT_LEVELS[this.owned.tint]?.opacity ?? c.opacity; c.color.set(this.owned.tint >= 2 ? '#05080a' : this.owned.tint === 1 ? '#0b1114' : '#16202a'); return c; }
        if (/^rim/.test(n) && this.owned.wheels > 0) { const st = WHEEL_STYLES[this.owned.wheels]; const c = mine(mat); c.color.set(st.color); c.metalness = st.metal; c.roughness = st.rough; return c; }
        return mat;
      });
      mesh.material = Array.isArray(mesh.material) ? next : next[0];
    });

    for (const mesh of signalMeshes) {
      const halves = splitBySide(mesh, carInv);
      if (!halves || !mesh.parent) { const c = mine(mesh.material as THREE.Material); mesh.material = c; const l = lamp(c, '#ff8a10'); lamps.left.push(l); lamps.right.push(l); continue; }
      mesh.parent.add(...halves);
      mesh.removeFromParent();
      lamps.left.push(lamp(halves[0].material as THREE.MeshStandardMaterial, '#ff8a10'));
      lamps.right.push(lamp(halves[1].material as THREE.MeshStandardMaterial, '#ff8a10'));
    }

    const doors: GLBRig['doors'] = [];
    root.traverse((o) => {
      if (!/door/i.test(o.name) || /handle|mirror|window|interior|gasket/i.test(o.name)) return;
      for (let a = o.parent; a; a = a.parent) if (/door/i.test(a.name)) return;
      const center = () => m.root.worldToLocal(new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()));
      const c0 = center();
      if (Math.abs(c0.x) < 0.2) return;
      const pq = o.parent!.getWorldQuaternion(new THREE.Quaternion());
      const rq = m.root.getWorldQuaternion(new THREE.Quaternion());
      const axis = Y_AXIS.clone().applyQuaternion(rq).applyQuaternion(pq.invert()).normalize();
      const base = o.quaternion.clone();
      o.quaternion.copy(Q.setFromAxisAngle(axis, 0.5)).multiply(base);
      o.updateMatrixWorld(true);
      const sign = Math.abs(center().x) > Math.abs(c0.x) ? 1 : -1;
      o.quaternion.copy(base);
      o.updateMatrixWorld(true);
      doors.push({ node: o, base, axis, sign, side: c0.x > 0 ? 1 : -1 });
    });

    let wheel: GLBRig['wheel'] = null;
    let steerNode: THREE.Object3D | null = null;
    root.traverse((o) => { if (!steerNode && /steering.?wheel/i.test(o.name)) steerNode = o.parent && /steer/i.test(o.parent.name) ? o.parent : o; });
    this.cockpit = null;
    if (steerNode) {
      const sn = steerNode as THREE.Object3D;
      const sq = sn.getWorldQuaternion(new THREE.Quaternion());
      const colDir = Y_AXIS.clone().applyQuaternion(sq);
      const sign = colDir.dot(Z_AXIS) < 0 ? 1 : -1;
      wheel = { node: sn, base: sn.quaternion.clone(), sign };
      const c = m.root.worldToLocal(new THREE.Box3().setFromObject(sn).getCenter(new THREE.Vector3()));
      const sy = Math.min(Math.max(0.04, (height - 1.45) * 0.5 + 0.04), height - 1.47);
      this.cockpit = {
        seat: new THREE.Vector3(c.x, sy, c.z - 0.62),
        passenger: new THREE.Vector3(Math.abs(c.x) < 0.2 ? -0.5 : -c.x, sy, Math.abs(c.x) < 0.2 ? c.z - 1.35 : c.z - 0.62),
        eye: new THREE.Vector3(c.x, c.y + 0.25, c.z - 0.55),
      };
    }

    m.body.updateMatrixWorld(true);
    m.body.attach(root);
    m.root.position.copy(savedPos);
    m.root.rotation.copy(savedRot);
    m.body.position.y = savedBody.y;
    m.body.rotation.x = savedBody.x;
    m.body.rotation.z = savedBody.z;
    m.root.updateMatrixWorld(true);
    paint.forEach((p) => p.color.set(this.owned.color));
    for (const c of m.body.children) if (c !== root) c.visible = false;
    m.wheels.forEach((w) => (w.pivot.visible = wheels.length !== 4));
    this.glb = { root, wheels, paint, lamps, doors, wheel };
  }

  get usesLicensedModel() {
    return !!this.glb;
  }

  applyOwned(o: OwnedVehicle) {
    this.owned = o;
    if (this.keyOf(o) !== this.visualKey) {
      this.group.remove(this.model.root);
      this.model.dispose();
      this.model = this.makeModel(o);
    }
    this.physics.applyUpgrades(o);
    this.physics.fuel = o.fuel;
    this.physics.health = o.health;
  }

  get seatRoot(): THREE.Object3D {
    return this.isTwoWheeler ? this.model.body : this.model.root;
  }

  place(x: number, z: number, heading: number) {
    this.physics.place(x, z, heading);
    this.physics.y = groundHeight(x, z);
    this.sync(0, 0);
  }

  update(dt: number, input: DriveInput | null, world: CollisionWorld, obstacles: Obstacle[]) {
    const p = this.physics;
    p.update(dt, input ?? IDLE, world, obstacles, groundHeight(p.x, p.z), !!input);
  }

  sync(night: number, _dt: number) {
    const p = this.physics;
    const m = this.model;
    m.root.position.set(p.x, p.y, p.z);
    m.root.rotation.y = p.heading;
    if (this.isTwoWheeler) {
      // two-wheelers lean the whole assembly into turns around its longitudinal axis
      m.root.rotation.z = p.roll;
      m.body.rotation.x = p.pitch;
      m.body.rotation.z = 0;
    } else {
      m.root.rotation.z = 0;
      m.body.rotation.x = p.pitch;
      m.body.rotation.z = p.roll;
      if (this.bodyY === null) this.bodyY = m.body.position.y;
      m.body.position.y = this.bodyY + RIDE[this.owned.suspension ?? 0];
    }
    for (const w of m.wheels) {
      if (w.front) w.pivot.rotation.y = p.steerAngle;
      w.spin.rotation.x = p.wheelSpin;
    }
    if (!this.isTwoWheeler) {
      // turning left (p.steerAngle > 0) must rotate the top of the steering wheel toward driver's left (+X => -Z rotation)
      m.steering.rotation.z = -p.steerAngle * 6;
    }
    const blink = Math.floor(performance.now() / 380) % 2 === 0;
    const on = this.lightsOn && p.engineOn;
    const sigL = blink && (this.signal === 'left' || this.signal === 'hazard');
    const sigR = blink && (this.signal === 'right' || this.signal === 'hazard');
    this.night = night;
    const G = this.glb;
    if (G) {
      if (G.wheels.length >= 4) {
        for (const w of G.wheels) {
          w.spin.rotation.x = p.wheelSpin;
          if (w.front) w.steer.rotation.y = p.steerAngle;
        }
      }
      if (G.wheel) G.wheel.node.quaternion.copy(G.wheel.base).multiply(Q.setFromAxisAngle(Y_AXIS, p.steerAngle * 7 * G.wheel.sign));
      for (const l of G.lamps.head) l.m.emissiveIntensity = on ? l.base : l.base * 0.03;
      for (const l of G.lamps.brake) l.m.emissiveIntensity = l.base * ((on ? 0.45 : 0.08) + (p.braking ? 1.6 : 0));
      for (const l of G.lamps.left) l.m.emissiveIntensity = sigL ? l.base * 1.5 : l.base * 0.03;
      for (const l of G.lamps.right) l.m.emissiveIntensity = sigR ? l.base * 1.5 : l.base * 0.03;
      if (this.door !== this.doorTarget) this.door = this.doorTarget > this.door ? Math.min(1, this.door + _dt / 0.45) : Math.max(0, this.door - _dt / 0.55);
      const e = this.door * this.door * (3 - 2 * this.door);
      for (const d of G.doors) if (d.side === 1) d.node.quaternion.copy(Q.setFromAxisAngle(d.axis, d.sign * e * 1.08)).multiply(d.base);
    }
    m.head.emissiveIntensity = on ? 2.6 : 0.08;
    m.tail.emissiveIntensity = (on ? 1.1 : 0.12) + (p.braking ? 2.8 : 0);
    m.amberL.emissiveIntensity = sigL ? 3.2 : 0.06;
    m.amberR.emissiveIntensity = sigR ? 3.2 : 0.06;
    if (m.spot) m.spot.intensity = night * 260;
  }

  dispose() {
    this.group.remove(this.model.root);
    this.model.dispose();
  }
}
