import * as THREE from 'three';
import { clone as skClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { CollisionWorld } from '@/game/physics/collision';
import type { Vec2, WeatherKind } from '@/types';
import { NET, frameToWorld, groundAt } from '@/game/world/guzor/network';
import { POIS } from '@/game/world/cityLayout';
import { findPath } from '@/game/nav/Navigator';
import { GAIT_SPEED } from '@/game/player/Player';
import { planAt, densityAt, ROLE_NAMES, type Plan, type PlaceKey, type Role } from './NPCSchedule';

const NAMES_M = ['Akmal', 'Bekzod', 'Dilshod', 'Farhod', 'G‘ayrat', 'Hamid', 'Islom', 'Jamshid', 'Komil', 'Lochin', 'Murod', 'Nodir', 'Oybek', 'Rustam', 'Sardor', 'Temur', 'Ulug‘bek', 'Zafar'];
const NAMES_F = ['Aziza', 'Barno', 'Dilnoza', 'Feruza', 'Gulnora', 'Hilola', 'Kamola', 'Lola', 'Madina', 'Nargiza', 'Oydin', 'Sevara', 'Shahlo', 'Zuhra'];
const ROLES: Role[] = ['resident', 'resident', 'resident', 'shopkeeper', 'vendor', 'mechanic', 'courier', 'office', 'office', 'pedestrian', 'visitor'];
const VIEW_R = 110, DROP_R = 145, SPEED = 1.35;

interface Body { root: THREE.Object3D; mixer: THREE.AnimationMixer; cur: THREE.AnimationAction | null; curName: string; avatar: number }
export interface NPC {
  id: number; name: string; role: Role; female: boolean; avatar: number; jitter: number;
  home: Vec2; places: Record<Exclude<PlaceKey, 'event' | 'home'>, Vec2>;
  plan: Plan; pos: Vec2; heading: number;
  trip: { from: Vec2; to: Vec2; dist: number; done: number } | null;
  body: Body | null; path: Vec2[]; pathI: number; talk: number; waitCross: number;
}

let seedState = 1;
const rnd = () => { seedState = (seedState * 16807) % 2147483647; return (seedState - 1) / 2147483646; };
const around = (p: Vec2, r0: number, r1: number): Vec2 => { const a = rnd() * Math.PI * 2, r = r0 + rnd() * (r1 - r0); return { x: p.x + Math.cos(a) * r, z: p.z + Math.sin(a) * r }; };
const poi = (kind: string) => POIS.find((p) => p.kind === kind)?.pos;

/**
 * Smart NPCs: individual identities with homes, workplaces and daily schedules (NPCSchedule),
 * simulated cheaply when far away and given a full Rocketbox body, pathfinding and collision when near the player.
 */
export class NPCManager {
  readonly group = new THREE.Group();
  readonly list: NPC[] = [];
  private pool = new Map<number, Body[]>();
  private timer = 0;
  private eventPlace: Vec2 | null = null;

  constructor(private col: CollisionWorld, private avatars: THREE.Object3D[], private clips: Record<string, THREE.AnimationClip>, seed: number, near: Vec2, femaleSet: Set<number>) {
    seedState = Math.max(1, Math.floor(seed) % 2147483646);
    const homes = NET.lots.filter((L) => L.kind === 'house' && !L.home && Math.hypot(L.cx - near.x, L.cz - near.z) < 520);
    const places = (...kinds: string[]) => kinds.map(poi).filter(Boolean) as Vec2[];
    const work: Record<Role, Vec2[]> = {
      resident: [], shopkeeper: places('bazaar', 'dealership'), vendor: places('bazaar'), mechanic: places('service'), courier: places('warehouse'),
      office: places('bank', 'jobs', 'realty'), pedestrian: places('bazaar', 'osh'), visitor: places('osh'),
    };
    const count = Math.min(40, homes.length);
    for (let i = 0; i < count && avatars.length; i++) {
      const L = homes[Math.floor(rnd() * homes.length)];
      const home = frameToWorld(L.ox, L.oz, L.rot, L.w / 2, -1.2);
      const role = ROLES[Math.floor(rnd() * ROLES.length)];
      const avatar = Math.floor(rnd() * avatars.length);
      const female = femaleSet.has(avatar);
      const w = work[role].length ? work[role][Math.floor(rnd() * work[role].length)] : home;
      this.list.push({
        id: i, role, avatar, female, jitter: (rnd() - 0.5) * 1.6,
        name: female ? `${NAMES_F[Math.floor(rnd() * NAMES_F.length)]} opa` : `${NAMES_M[Math.floor(rnd() * NAMES_M.length)]} aka`,
        home, places: { work: role === 'resident' ? around(home, 1.5, 3) : around(w, 3, 9), lunch: around(poi('osh') ?? home, 3, 8), shop: around(poi('bazaar') ?? home, 4, 12), stroll: around(home, 8, 25) },
        plan: { place: 'home', indoors: true, anim: 'idle', label: '' }, pos: { ...home }, heading: 0, trip: null, body: null, path: [], pathI: 0, talk: 0, waitCross: 0,
      });
    }
  }

  private target(n: NPC): Vec2 {
    if (n.plan.place === 'home') return n.home;
    if (n.plan.place === 'event') return this.eventPlace ? { x: this.eventPlace.x + Math.cos(n.id * 2.4) * (5 + (n.id % 5)), z: this.eventPlace.z + Math.sin(n.id * 2.4) * (5 + (n.id % 5)) } : n.home;
    return n.places[n.plan.place];
  }

  /** abstract schedule step for everyone (cheap), full simulation for the few near the player */
  update(dt: number, player: Vec2, minutes: number, weather: WeatherKind, eventPlace: Vec2 | null, cars: { x: number; z: number; r: number }[], hidden: boolean) {
    this.eventPlace = eventPlace;
    this.timer -= dt;
    const speed = weather === 'rain' || weather === 'dust' ? 1.8 : SPEED;
    if (this.timer <= 0) {
      this.timer = 0.5;
      for (const n of this.list) {
        const plan = planAt(n.role, minutes, n.jitter, weather, !!eventPlace);
        if (plan.place !== n.plan.place || plan.indoors !== n.plan.indoors) {
          n.plan = plan;
          const to = this.target(n);
          const from = n.body ? { x: n.body.root.position.x, z: n.body.root.position.z } : n.pos;
          n.trip = { from: { ...from }, to, dist: Math.hypot(to.x - from.x, to.z - from.z), done: 0 };
          n.path = [];
        } else n.plan = plan;
      }
      // who gets a body: nearest outdoor people, limited by hour and weather
      const cap = hidden ? 0 : densityAt(minutes, weather);
      const ranked = this.list
        .filter((n) => !(n.plan.indoors && !n.trip))
        .map((n) => ({ n, d: Math.hypot(n.pos.x - player.x, n.pos.z - player.z) }))
        .sort((a, b) => a.d - b.d);
      const want = new Set(ranked.filter((r) => r.d < VIEW_R).slice(0, cap).map((r) => r.n));
      for (const n of this.list) {
        const d = Math.hypot(n.pos.x - player.x, n.pos.z - player.z);
        if (n.body && !want.has(n) && (d > DROP_R || hidden || cap === 0 || (n.plan.indoors && !n.trip))) this.release(n);
        else if (!n.body && want.has(n)) this.spawn(n);
      }
    }
    for (const n of this.list) {
      if (n.trip) {
        if (n.body) this.walkBody(n, dt, speed, player, cars);
        else {
          n.trip.done = Math.min(n.trip.dist, n.trip.done + speed * dt);
          const k = n.trip.dist > 0 ? n.trip.done / n.trip.dist : 1;
          n.pos = { x: n.trip.from.x + (n.trip.to.x - n.trip.from.x) * k, z: n.trip.from.z + (n.trip.to.z - n.trip.from.z) * k };
          if (k >= 1) n.trip = null;
        }
      }
      if (n.body) this.animateBody(n, dt, player);
    }
  }

  private spawn(n: NPC) {
    let b = this.pool.get(n.avatar)?.pop();
    if (!b) {
      const root = skClone(this.avatars[n.avatar]);
      root.traverse((o) => ((o as THREE.Mesh).castShadow = true));
      b = { root, mixer: new THREE.AnimationMixer(root), cur: null, curName: '', avatar: n.avatar };
    }
    // never appear inside a wall
    const q = { x: n.pos.x, z: n.pos.z };
    this.col.resolveCircle(q, 0.3);
    n.pos = q;
    b.root.position.set(q.x, groundAt(q.x, q.z), q.z);
    b.root.visible = true;
    this.group.add(b.root);
    n.body = b;
    n.path = [];
  }

  private release(n: NPC) {
    const b = n.body!;
    n.pos = { x: b.root.position.x, z: b.root.position.z };
    if (n.trip) n.trip = { from: { ...n.pos }, to: n.trip.to, dist: Math.hypot(n.trip.to.x - n.pos.x, n.trip.to.z - n.pos.z), done: 0 };
    b.root.removeFromParent();
    b.mixer.stopAllAction();
    b.cur = null;
    b.curName = '';
    const arr = this.pool.get(b.avatar) ?? [];
    arr.push(b);
    this.pool.set(b.avatar, arr);
    n.body = null;
  }

  private play(b: Body, name: string, timeScale = 1) {
    if (b.curName === name) { if (b.cur) b.cur.timeScale = timeScale; return; }
    const clip = this.clips[name] ?? this.clips.idle;
    if (!clip) return;
    const a = b.mixer.clipAction(clip);
    a.reset().setLoop(THREE.LoopRepeat, Infinity).play();
    a.time = Math.random() * clip.duration;
    a.timeScale = timeScale;
    if (b.cur) b.cur.crossFadeTo(a, 0.35, false);
    b.cur = a;
    b.curName = name;
  }

  /** sidewalk route: road A* path offset to the right-hand kerb, then straight to the spot */
  private route(from: Vec2, to: Vec2): Vec2[] {
    if (Math.hypot(to.x - from.x, to.z - from.z) < 30) return [to];
    const raw = findPath(from, to);
    const out: Vec2[] = [];
    for (let i = 1; i < raw.length - 1; i++) {
      const a = raw[i - 1], c = raw[i + 1];
      const dx = c.x - a.x, dz = c.z - a.z, l = Math.hypot(dx, dz) || 1;
      out.push({ x: raw[i].x - (dz / l) * 4.2, z: raw[i].z + (dx / l) * 4.2 });
    }
    out.push(to);
    return out;
  }

  private walkBody(n: NPC, dt: number, speed: number, player: Vec2, cars: { x: number; z: number; r: number }[]) {
    const b = n.body!, p = b.root.position;
    if (!n.path.length) { n.path = this.route({ x: p.x, z: p.z }, n.trip!.to); n.pathI = 0; }
    const t = n.path[Math.min(n.pathI, n.path.length - 1)];
    let dx = t.x - p.x, dz = t.z - p.z;
    const d = Math.hypot(dx, dz);
    if (d < 1.2) {
      if (n.pathI < n.path.length - 1) n.pathI++;
      else { n.trip = null; n.pos = { x: p.x, z: p.z }; n.path = []; }
      return;
    }
    dx /= d; dz /= d;
    // wait for cars before stepping in front of them (crossing behaviour)
    let blocked = false;
    for (const c of cars) {
      const cx = c.x - p.x, cz = c.z - p.z, ahead = cx * dx + cz * dz, side = Math.abs(cx * dz - cz * dx);
      if (ahead > 0 && ahead < 7 && side < c.r + 1.2) { blocked = true; break; }
    }
    // keep a little distance from Joshqin and other walkers
    let sx = 0, sz = 0;
    const push = (ox: number, oz: number, r: number) => { const ex = p.x - ox, ez = p.z - oz, e = Math.hypot(ex, ez); if (e > 0.01 && e < r) { sx += (ex / e) * (r - e); sz += (ez / e) * (r - e); } };
    push(player.x, player.z, 1.1);
    for (const o of this.list) if (o !== n && o.body) push(o.body.root.position.x, o.body.root.position.z, 0.9);
    n.waitCross = blocked ? n.waitCross + dt : 0;
    const v = blocked && n.waitCross < 6 ? 0 : speed;
    const q = { x: p.x + (dx * v + sx * 2) * dt, z: p.z + (dz * v + sz * 2) * dt };
    this.col.resolveCircle(q, 0.3);
    p.set(q.x, groundAt(q.x, q.z), q.z);
    n.heading = Math.atan2(dx, dz);
    n.pos = { x: q.x, z: q.z };
    this.play(b, v > 0 ? 'walk' : 'idle', v > 0 ? v / GAIT_SPEED.walk : 1);
  }

  private animateBody(n: NPC, dt: number, player: Vec2) {
    const b = n.body!;
    if (n.talk > 0) {
      n.talk -= dt;
      n.heading = Math.atan2(player.x - b.root.position.x, player.z - b.root.position.z);
      this.play(b, 'talk');
    } else if (!n.trip) this.play(b, n.plan.indoors ? 'idle' : n.plan.anim);
    const cur = b.root.rotation.y;
    const diff = Math.atan2(Math.sin(n.heading - cur), Math.cos(n.heading - cur));
    b.root.rotation.y = cur + diff * Math.min(1, dt * 6);
    b.mixer.update(dt);
  }

  /** nearest person with a body for "E — gaplashish" */
  nearest(p: Vec2, r: number): NPC | null {
    let best: NPC | null = null, bd = r * r;
    for (const n of this.list) {
      if (!n.body) continue;
      const d = (n.body.root.position.x - p.x) ** 2 + (n.body.root.position.z - p.z) ** 2;
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }

  talk(n: NPC) {
    n.talk = 3.5;
    const lines: Record<PlaceKey, string> = {
      home: 'Assalomu alaykum! Hozir uyga kirib ketyapman.', work: 'Va alaykum assalom! Ishdaman, kechroq gaplashamiz.',
      lunch: 'Osh markazida tushlik qilyapmiz, sizam keling!', shop: 'Bozorga chiqdim, narxlar bugun yaxshi.',
      stroll: 'Kechqurun mahallada aylanib turibmiz.', event: 'Tadbir zo‘r bo‘lyapti, qatnashing!',
    };
    return `${n.name} (${ROLE_NAMES[n.role]}, ${n.plan.label}): ${lines[n.plan.place]}`;
  }

  get bodies() {
    return this.list.filter((n) => n.body).length;
  }
}
