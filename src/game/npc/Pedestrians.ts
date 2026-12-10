import * as THREE from 'three';
import { clone as skClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { groundHeight } from '@/game/world/cityLayout';
import { NET } from '@/game/world/guzor/network';
import { GAIT_SPEED } from '@/game/player/Player';
import type { Vec2 } from '@/types';
import { pick } from '@/utils/math';

const NAMES_M = ['Aziz', 'Bobur', 'Doston', 'Eldor', 'Farrux', 'G‘olib', 'Humoyun', 'Ibrohim', 'Jasur', 'Kamol', 'Laziz', 'Mirzo', 'Nurbek', 'Otabek', 'Ravshan', 'Sanjar', 'Timur', 'Umid', 'Vohid', 'Ziyod'];
const NAMES_F = ['Asal', 'Dilbar', 'Diyora', 'Farangiz', 'Guli', 'Hilola', 'Iroda', 'Jasmin', 'Kamila', 'Laylo', 'Madina', 'Mohira', 'Nargiza', 'Nigora', 'Rayhon', 'Sabina', 'Shahzoda', 'Zarin'];
const ROLES = ['Talaba', 'Savdogar', 'Muhandis', 'Haydovchi', 'Bog‘bon', 'O‘qituvchi', 'Yo‘lovchi', 'Shifokor', 'Hunarmand'];

interface PedBody {
  root: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  cur: THREE.AnimationAction | null;
  curName: string;
  avatar: number;
}

export interface Ped {
  id: number;
  name: string;
  role: string;
  female: boolean;
  avatar: number;
  scale: number;
  e: number;
  s: number;
  side: number;
  dir: number;
  speed: number;
  inset: number;
  dodge: number;
  x: number;
  z: number;
  heading: number;
  active: boolean;
  talk: number;
  talking: boolean;
  body: PedBody | null;
}

export class Pedestrians {
  readonly group = new THREE.Group();
  private peds: Ped[] = [];
  private avatars: THREE.Object3D[] = [];
  private clips: Record<string, THREE.AnimationClip> = {};
  private femaleSet = new Set<number>();
  private pool = new Map<number, PedBody[]>();
  target = 20;

  constructor(private max: number) {
    for (let n = 0; n < max; n++) {
      this.peds.push({
        id: n,
        name: `Yo‘lovchi ${n + 1}`,
        role: 'Yo‘lovchi',
        female: false,
        avatar: 0,
        scale: 1,
        e: 0,
        s: 0,
        side: 1,
        dir: 1,
        speed: 1.3,
        inset: 2,
        dodge: 0,
        x: 0,
        z: 0,
        heading: 0,
        active: false,
        talk: 0,
        talking: false,
        body: null,
      });
    }
  }

  /** Provide rigged Rocketbox human avatars and shared animation clips (zero stickmen) */
  setModels(avatars: THREE.Object3D[], clips: Record<string, THREE.AnimationClip>, femaleSet: Set<number>) {
    this.avatars = avatars;
    this.clips = clips;
    this.femaleSet = femaleSet;
    // Clear any cached bodies if avatars reload
    for (const ped of this.peds) {
      if (ped.body) this.releaseBody(ped);
    }
    this.pool.clear();
  }

  private acquireBody(ped: Ped) {
    if (!this.avatars.length) return;
    const avatar = ped.avatar % this.avatars.length;
    let b = this.pool.get(avatar)?.pop();
    if (!b) {
      const root = skClone(this.avatars[avatar]);
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          m.castShadow = true;
          m.frustumCulled = false;
        }
      });
      b = { root, mixer: new THREE.AnimationMixer(root), cur: null, curName: '', avatar };
    }
    b.root.scale.setScalar(ped.scale);
    b.root.visible = true;
    this.group.add(b.root);
    ped.body = b;
  }

  private releaseBody(ped: Ped) {
    const b = ped.body;
    if (!b) return;
    b.root.removeFromParent();
    b.mixer.stopAllAction();
    b.cur = null;
    b.curName = '';
    const arr = this.pool.get(b.avatar) ?? [];
    arr.push(b);
    this.pool.set(b.avatar, arr);
    ped.body = null;
  }

  private play(b: PedBody, name: string, timeScale = 1) {
    if (b.curName === name) {
      if (b.cur) b.cur.timeScale = timeScale;
      return;
    }
    const clip = this.clips[name] ?? this.clips.walk ?? this.clips.idle;
    if (!clip) return;
    const a = b.mixer.clipAction(clip);
    a.reset().setLoop(THREE.LoopRepeat, Infinity).play();
    a.time = Math.random() * clip.duration;
    a.timeScale = timeScale;
    if (b.cur) b.cur.crossFadeTo(a, 0.28, false);
    b.cur = a;
    b.curName = name;
  }

  /** walk along the edge of a street; at a junction carry on along another street */
  private place(ped: Ped) {
    let e = NET.edges[ped.e];
    if (ped.s > e.len - 2.5 || ped.s < 2.5) {
      const nodeId = ped.s > e.len / 2 ? e.b : e.a;
      const opts = NET.nodes[nodeId].edges.filter((id) => id !== e.id && NET.edges[id].cls !== 'highway');
      if (opts.length) {
        const ne = NET.edges[pick(Math.random, opts)];
        ped.e = ne.id;
        ped.dir = ne.a === nodeId ? 1 : -1;
        ped.s = ped.dir > 0 ? 3 : ne.len - 3;
        e = ne;
      } else {
        ped.dir = -ped.dir;
        ped.s = Math.max(2.6, Math.min(e.len - 2.6, ped.s));
      }
    }
    const p = NET.pointAt(e, ped.s);
    const off = e.width / 2 + (e.sidewalk ? 1.6 : 0.9) + ped.inset;
    ped.x = p.x - p.tz * off * ped.side;
    ped.z = p.z + p.tx * off * ped.side;
    ped.heading = Math.atan2(p.tx * ped.dir, p.tz * ped.dir);
  }

  private spawn(px: number, pz: number) {
    if (!this.avatars.length) return;
    const ped = this.peds.find((q) => !q.active);
    if (!ped) return;
    for (let tries = 0; tries < 10; tries++) {
      const a = Math.random() * Math.PI * 2, r = 24 + Math.random() * 130;
      const hit = NET.nearestRoad(px + Math.cos(a) * r, pz + Math.sin(a) * r, 40);
      if (!hit || hit.e.cls === 'highway' || hit.e.zone === 'fields') continue;
      if (hit.e.zone === 'village' && Math.random() < 0.55) continue;
      const avatar = Math.floor(Math.random() * this.avatars.length);
      const female = this.femaleSet.has(avatar);
      const baseName = female ? pick(Math.random, NAMES_F) : pick(Math.random, NAMES_M);
      Object.assign(ped, {
        avatar,
        female,
        name: female ? `${baseName} opa` : `${baseName} aka`,
        role: pick(Math.random, ROLES),
        scale: 0.95 + Math.random() * 0.1,
        e: hit.e.id,
        s: Math.max(3, Math.min(hit.e.len - 3, hit.s)),
        side: Math.random() < 0.5 ? 1 : -1,
        dir: Math.random() < 0.5 ? 1 : -1,
        speed: 1.15 + Math.random() * 0.45,
        inset: Math.random() * 1.2,
        dodge: 0,
        active: true,
        talk: 0,
        talking: false,
      });
      this.place(ped);
      if (Math.hypot(ped.x - px, ped.z - pz) < 20) continue;
      this.acquireBody(ped);
      return;
    }
    ped.active = false;
  }

  update(dt: number, px: number, pz: number, threats: { x: number; z: number; speed: number }[]) {
    if (!this.avatars.length) return;
    const want = Math.min(this.max, Math.round(this.target));
    const active = this.peds.filter((p) => p.active);
    if (active.length < want) this.spawn(px, pz);

    for (const ped of this.peds) {
      if (!ped.active) continue;
      if (Math.hypot(ped.x - px, ped.z - pz) > 190 || active.length > want + 2) {
        if (!ped.talking) {
          ped.active = false;
          this.releaseBody(ped);
          continue;
        }
      }
      if (!ped.body) this.acquireBody(ped);
      const b = ped.body;
      if (!b) continue;

      if (ped.talking || ped.talk > 0) {
        if (ped.talk > 0) ped.talk -= dt;
        const targetH = Math.atan2(px - ped.x, pz - ped.z);
        const diff = Math.atan2(Math.sin(targetH - b.root.rotation.y), Math.cos(targetH - b.root.rotation.y));
        b.root.rotation.y += diff * Math.min(1, dt * 7);
        this.play(b, 'talk', 1);
        b.root.position.set(ped.x, groundHeight(ped.x, ped.z), ped.z);
        b.mixer.update(dt);
        continue;
      }

      let speed = ped.speed;
      for (const t of threats) {
        const d = Math.hypot(t.x - ped.x, t.z - ped.z);
        if (d < 7 && t.speed > 1.2) {
          ped.dodge = Math.min(1.6, ped.dodge + dt * 4);
          speed *= 1.8;
        } else if (d < 1.2) {
          ped.dodge = Math.min(1, ped.dodge + dt * 3);
        }
      }
      ped.dodge = Math.max(0, ped.dodge - dt * 0.4);
      ped.s += speed * dt * ped.dir;
      const saved = ped.inset;
      ped.inset = saved + ped.dodge;
      this.place(ped);
      ped.inset = saved;

      const gy = groundHeight(ped.x, ped.z);
      b.root.position.set(ped.x, gy, ped.z);
      const diff = Math.atan2(Math.sin(ped.heading - b.root.rotation.y), Math.cos(ped.heading - b.root.rotation.y));
      b.root.rotation.y += diff * Math.min(1, dt * 8);
      this.play(b, speed > 1.8 ? 'run' : 'walk', speed / Math.max(0.5, GAIT_SPEED.walk));
      b.mixer.update(dt);
    }
  }

  /** Nearest active human pedestrian for "E — suhbatlashish" */
  nearest(p: Vec2, maxD: number): Ped | null {
    let best: Ped | null = null;
    let bd = maxD * maxD;
    for (const ped of this.peds) {
      if (!ped.active || !ped.body) continue;
      const d = (ped.x - p.x) ** 2 + (ped.z - p.z) ** 2;
      if (d < bd) {
        bd = d;
        best = ped;
      }
    }
    return best;
  }

  setTalking(ped: Ped | null, talking: boolean) {
    for (const q of this.peds) {
      if (q !== ped && q.talking) q.talking = false;
    }
    if (ped) {
      ped.talking = talking;
      if (talking) ped.talk = 1.5;
    }
  }

  /** positions for collision checks with the player's car */
  positions() {
    return this.peds.filter((p) => p.active).map((p) => ({ x: p.x, z: p.z }));
  }
}
