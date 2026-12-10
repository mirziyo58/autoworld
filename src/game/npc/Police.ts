import * as THREE from 'three';
import { clone as skClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { OwnedVehicle } from '@/types';
import type { TextureLib } from '@/game/world/textures';
import type { CollisionWorld } from '@/game/physics/collision';
import { Vehicle } from '@/game/vehicles/Vehicle';
import type { Obstacle } from '@/game/vehicles/VehiclePhysics';
import { GAIT_SPEED, type AvatarSource } from '@/game/player/Player';
import { NET, groundAt } from '@/game/world/guzor/network';
import { angleDiff, clamp, dampAngle } from '@/utils/math';

interface Officer {
  group: THREE.Group;
  mixer: THREE.AnimationMixer;
  clips: Record<string, THREE.AnimationClip>;
  cur: THREE.AnimationAction | null;
  x: number;
  z: number;
  heading: number;
  speed: number;
}

interface Unit {
  v: Vehicle;
  red: THREE.MeshStandardMaterial;
  blue: THREE.MeshStandardMaterial;
  stuck: number;
  reverse: number;
  phase: 'chase' | 'dismount';
  officer: Officer | null;
}

/**
 * Fictional GAI/police response for the wanted system (levels 0–3).
 * Level 2 → one patrol car, level 3 → two. When a patrol closes in on a slowed
 * player, the car stops, opens its door, and a GAI officer dismounts on foot to
 * arrest the driver and impound the stolen vehicle.
 */
export class Police {
  readonly units: Unit[] = [];
  private spawnTimer = 0;
  private catchTimer = 0;
  private serial = 0;

  constructor(private tex: TextureLib, private scene: THREE.Scene, private getOfficerAvatar?: () => AvatarSource | null) {}

  private spawn(px: number, pz: number) {
    for (let tries = 0; tries < 24; tries++) {
      const a = Math.random() * Math.PI * 2, r = 60 + Math.random() * 85;
      const hit = NET.nearestRoad(px + Math.cos(a) * r, pz + Math.sin(a) * r, 40);
      if (!hit) continue;
      const q = NET.pointAt(hit.e, hit.s);
      const p = { x: q.x - q.tz * hit.e.lane, z: q.z + q.tx * hit.e.lane };
      const d = Math.hypot(p.x - px, p.z - pz);
      if (d < 45 || d > 175) continue;
      const rec: OwnedVehicle = {
        uid: `police-${this.serial++}`, specId: 'amir', color: '#f4f4f2', wheels: 2, tint: 2, plate: '70 P 112 UZ', engine: 2, handling: 3, health: 100, fuel: 60,
      };
      const v = new Vehicle(rec, this.tex, false, false);
      v.borrowed = true;
      const red = new THREE.MeshStandardMaterial({ color: '#5a0000', emissive: '#ff1010', emissiveIntensity: 0 });
      const blue = new THREE.MeshStandardMaterial({ color: '#00144a', emissive: '#1a4dff', emissiveIntensity: 0 });
      const H = v.spec.dims.height;
      for (const [m, x] of [[red, 0.32], [blue, -0.32]] as const) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.12, 0.26), m);
        bar.position.set(x, H + 0.06, -0.15);
        v.model.body.add(bar);
      }
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(v.spec.dims.width + 0.02, 0.12, 2.2), new THREE.MeshStandardMaterial({ color: '#1f4e8c', roughness: 0.4 }));
      stripe.position.set(0, v.spec.shape.belt - 0.28, 0);
      v.model.body.add(stripe);
      v.place(p.x, p.z, Math.atan2(px - p.x, pz - p.z));
      this.scene.add(v.group);
      this.units.push({ v, red, blue, stuck: 0, reverse: 0, phase: 'chase', officer: null });
      return;
    }
  }

  private spawnOfficer(u: Unit, px: number, pz: number): Officer | null {
    const src = this.getOfficerAvatar?.();
    if (!src) return null;
    const p = u.v.physics;
    const ox = p.x + Math.cos(p.heading) * (u.v.spec.dims.width / 2 + 0.65);
    const oz = p.z - Math.sin(p.heading) * (u.v.spec.dims.width / 2 + 0.65);
    const group = new THREE.Group();
    const m = skClone(src.scene);
    m.getObjectByName('accessories')?.removeFromParent();
    m.scale.setScalar(src.scale);
    m.traverse((o) => ((o as THREE.Mesh).castShadow = true));
    group.add(m);
    const heading = Math.atan2(px - ox, pz - oz);
    group.position.set(ox, groundAt(ox, oz), oz);
    group.rotation.y = heading;
    this.scene.add(group);
    const mixer = new THREE.AnimationMixer(m);
    const clip = src.clips.run ?? src.clips.walk ?? src.clips.idle;
    let cur: THREE.AnimationAction | null = null;
    if (clip) {
      cur = mixer.clipAction(clip);
      cur.setLoop(THREE.LoopRepeat, Infinity);
      cur.play();
    }
    return { group, mixer, clips: src.clips, cur, x: ox, z: oz, heading, speed: 0 };
  }

  private playOfficer(off: Officer, name: string, timeScale: number) {
    const clip = off.clips[name] ?? off.clips.idle;
    if (!clip) return;
    const next = off.mixer.clipAction(clip);
    if (next !== off.cur) {
      next.reset();
      next.setLoop(THREE.LoopRepeat, Infinity);
      next.play();
      if (off.cur) off.cur.crossFadeTo(next, 0.2, false);
      off.cur = next;
    }
    next.timeScale = timeScale;
  }

  private removeOfficer(u: Unit) {
    if (!u.officer) return;
    u.officer.mixer.stopAllAction();
    this.scene.remove(u.officer.group);
    u.officer = null;
  }

  clear() {
    for (const u of this.units) {
      this.removeOfficer(u);
      this.scene.remove(u.v.group);
      u.v.dispose();
    }
    this.units.length = 0;
    this.catchTimer = 0;
  }

  /** returns distance to the nearest unit/officer and whether the player has been caught */
  update(dt: number, wanted: number, px: number, pz: number, playerSpeed: number, world: CollisionWorld, obstacles: Obstacle[], night: number) {
    const want = wanted >= 3 ? 2 : wanted >= 2 ? 1 : 0;
    this.spawnTimer -= dt;
    if (this.units.length < want && this.spawnTimer <= 0) {
      this.spawnTimer = 1.8;
      this.spawn(px, pz);
    }
    if (wanted === 0 && this.units.length) this.clear();
    let nearest = Infinity;
    let officerCaught = false;
    const blink = Math.floor(performance.now() / 180) % 2 === 0;
    for (const u of this.units) {
      const p = u.v.physics;
      const dx = px - p.x, dz = pz - p.z;
      const dist = Math.hypot(dx, dz);
      nearest = Math.min(nearest, dist);

      if (u.phase === 'chase' && dist < 12.5 && playerSpeed < 4.5 && Math.abs(p.vx) < 8) {
        u.phase = 'dismount';
        u.v.setDoor(true);
        u.officer = this.spawnOfficer(u, px, pz);
      }

      if (u.phase === 'dismount') {
        u.v.update(dt, { throttle: 0, brake: 1, steer: 0, handbrake: true }, world, obstacles);
        u.v.sync(night, dt);
        u.red.emissiveIntensity = blink ? 4 : 0.2;
        u.blue.emissiveIntensity = blink ? 0.2 : 4;
        if (u.officer) {
          const off = u.officer;
          const odx = px - off.x, odz = pz - off.z;
          const odist = Math.hypot(odx, odz);
          nearest = Math.min(nearest, odist);
          const wantH = Math.atan2(odx, odz);
          off.heading = dampAngle(off.heading, wantH, 10, dt);
          const spd = odist > 1.4 ? 3.8 : 0;
          off.speed = spd;
          off.x += Math.sin(off.heading) * spd * dt;
          off.z += Math.cos(off.heading) * spd * dt;
          const op = { x: off.x, z: off.z };
          world.resolveCircle(op, 0.34);
          off.x = op.x;
          off.z = op.z;
          off.group.position.set(off.x, groundAt(off.x, off.z), off.z);
          off.group.rotation.y = off.heading;
          this.playOfficer(off, spd > 2 ? 'run' : spd > 0.2 ? 'walk' : 'idle', spd > 2 ? spd / GAIT_SPEED.run : 1);
          off.mixer.update(dt);
          if (odist < 2.2) officerCaught = true;
          if (dist > 22 && playerSpeed > 6.5 && odist > 24) {
            this.removeOfficer(u);
            u.v.setDoor(false);
            u.phase = 'chase';
          }
        } else if (dist > 18 && playerSpeed > 6.5) {
          u.v.setDoor(false);
          u.phase = 'chase';
        }
        continue;
      }

      const desired = Math.atan2(dx, dz);
      let diff = angleDiff(p.heading, desired);
      // look-ahead obstacle avoidance
      const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
      const ahead = world.raycast(p.x, p.z, fx, fz, 14, 0.5);
      if (ahead < 10) {
        const l = world.raycast(p.x, p.z, Math.sin(p.heading + 0.7), Math.cos(p.heading + 0.7), 14, 0.5);
        const r = world.raycast(p.x, p.z, Math.sin(p.heading - 0.7), Math.cos(p.heading - 0.7), 14, 0.5);
        diff += l > r ? 0.9 : -0.9;
      }
      let throttle = dist > 9 ? (Math.abs(diff) > 1.3 ? 0.45 : 1) : 0;
      let brake = dist < 9 ? 1 : 0;
      if (Math.abs(p.vx) < 0.8 && throttle > 0) u.stuck += dt;
      else u.stuck = Math.max(0, u.stuck - dt);
      if (u.stuck > 1.8) {
        u.reverse = 1.3;
        u.stuck = 0;
      }
      let steer = -clamp(diff * 2.2, -1, 1);
      if (u.reverse > 0) {
        u.reverse -= dt;
        throttle = 0;
        brake = 1;
        steer = -steer;
      }
      u.v.update(dt, { throttle, brake, steer, handbrake: false }, world, obstacles);
      u.v.sync(night, dt);
      u.red.emissiveIntensity = blink ? 4 : 0.2;
      u.blue.emissiveIntensity = blink ? 0.2 : 4;
    }
    if (wanted >= 1 && nearest < 6.5 && playerSpeed < 1.2) this.catchTimer += dt;
    else this.catchTimer = Math.max(0, this.catchTimer - dt);
    const caught = officerCaught || this.catchTimer > 2.8;
    if (caught) this.catchTimer = 0;
    return { nearest, caught, officerArrest: officerCaught };
  }

  obstacles(): Obstacle[] {
    const out: Obstacle[] = [];
    for (const u of this.units) {
      const p = u.v.physics;
      const off = u.v.spec.dims.length * 0.28;
      out.push({ x: p.x + Math.sin(p.heading) * off, z: p.z + Math.cos(p.heading) * off, r: 0.95 }, { x: p.x - Math.sin(p.heading) * off, z: p.z - Math.cos(p.heading) * off, r: 0.95 });
    }
    return out;
  }
}
