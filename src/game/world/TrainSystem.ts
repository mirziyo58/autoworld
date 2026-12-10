import * as THREE from 'three';
import { BOUNDS, NET, RAIL_Z, STATION, baseH } from './guzor/network';
import type { Obstacle } from '@/game/vehicles/VehiclePhysics';
import type { Vec2 } from '@/types';
import { clamp } from '@/utils/math';

interface Crossing {
  x: number;
  z: number;
  halfW: number;
  armN: THREE.Group;
  armS: THREE.Group;
  lampN1: THREE.MeshStandardMaterial;
  lampN2: THREE.MeshStandardMaterial;
  lampS1: THREE.MeshStandardMaterial;
  lampS2: THREE.MeshStandardMaterial;
  closedAmt: number;
}

interface TrainCar {
  group: THREE.Group;
  wheels: THREE.Mesh[];
  offset: number; // longitudinal offset relative to train center (+x = front/east)
  isLoco: boolean;
}

const CAR_SPACING = 24.5;
const X_MIN = BOUNDS.x0 - 480;
const X_MAX = BOUNDS.x1 + 480;

function railSurfaceY(x: number) {
  return Math.max(baseH(x, RAIL_Z - 2), baseH(x, RAIL_Z + 2)) + 0.35;
}

export class TrainSystem {
  readonly group = new THREE.Group();
  readonly obstacles: Obstacle[] = [];
  readonly trafficBlockers: { x: number; z: number; r: number }[] = [];

  private cars: TrainCar[] = [];
  private crossings: Crossing[] = [];
  private centerX = STATION.x - 240;
  private dir: 1 | -1 = 1;
  private speed = 16;
  private dwellTimer = 0;
  private stationServed = false;
  private wheelAngle = 0;
  private blinkPhase = 0;
  private headMat!: THREE.MeshStandardMaterial;
  private beamMesh!: THREE.Mesh;

  onHorn: (() => void) | null = null;

  constructor(private shadows: boolean) {
    this.buildTrain();
    this.buildCrossings();
  }

  private buildTrain() {
    const bodyBlue = new THREE.MeshStandardMaterial({ color: '#1b3d6e', metalness: 0.45, roughness: 0.35 });
    const bodyWhite = new THREE.MeshStandardMaterial({ color: '#eef2f6', metalness: 0.25, roughness: 0.42 });
    const stripeGreen = new THREE.MeshStandardMaterial({ color: '#1e8a52', metalness: 0.3, roughness: 0.4 });
    const stripeGold = new THREE.MeshStandardMaterial({ color: '#e5a93b', metalness: 0.6, roughness: 0.3 });
    const roofMat = new THREE.MeshStandardMaterial({ color: '#7a828c', metalness: 0.6, roughness: 0.4 });
    const darkSteel = new THREE.MeshStandardMaterial({ color: '#1e2228', metalness: 0.65, roughness: 0.45 });
    const wheelSteel = new THREE.MeshStandardMaterial({ color: '#454c54', metalness: 0.8, roughness: 0.3 });
    const glassMat = new THREE.MeshStandardMaterial({ color: '#14202b', metalness: 0.8, roughness: 0.12 });
    this.headMat = new THREE.MeshStandardMaterial({ color: '#fff4d4', emissive: '#ffebb3', emissiveIntensity: 2.2 });

    const wheelGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.16, 16).rotateX(Math.PI / 2);

    // 5-car trainset: Front Locomotive (offset +49), 3 Passenger Coaches (+24.5, 0, -24.5), Rear Control Locomotive (-49)
    const offsets = [CAR_SPACING * 2, CAR_SPACING, 0, -CAR_SPACING, -CAR_SPACING * 2];
    for (let idx = 0; idx < offsets.length; idx++) {
      const isFrontLoco = idx === 0;
      const isTailLoco = idx === offsets.length - 1;
      const isLoco = isFrontLoco || isTailLoco;
      const g = new THREE.Group();
      const wheels: THREE.Mesh[] = [];

      // Underframe chassis + couplers
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(23.2, 0.42, 2.75), darkSteel);
      chassis.position.set(0, 0.72, 0);
      chassis.castShadow = this.shadows;
      g.add(chassis);

      // Bogies + spinning steel wheels
      for (const bx of [-7.5, 7.5]) {
        const bogie = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.36, 2.2), darkSteel);
        bogie.position.set(bx, 0.48, 0);
        g.add(bogie);
        for (const wx of [-1.25, 1.25]) {
          for (const wz of [-0.76, 0.76]) {
            const w = new THREE.Mesh(wheelGeo, wheelSteel);
            w.position.set(bx + wx, 0.46, wz);
            w.castShadow = this.shadows;
            g.add(w);
            wheels.push(w);
          }
        }
      }

      if (isLoco) {
        // Main locomotive body (O'zbekiston Temir Yo'llari Afrosiyob/Electrolocomotive style)
        const mainHull = new THREE.Mesh(new THREE.BoxGeometry(19.6, 2.75, 3.05), bodyWhite);
        mainHull.position.set(isFrontLoco ? -1.2 : 1.2, 2.28, 0);
        mainHull.castShadow = this.shadows;
        g.add(mainHull);

        const lowerBand = new THREE.Mesh(new THREE.BoxGeometry(19.7, 0.72, 3.09), bodyBlue);
        lowerBand.position.set(isFrontLoco ? -1.2 : 1.2, 1.26, 0);
        g.add(lowerBand);

        const greenLine = new THREE.Mesh(new THREE.BoxGeometry(19.72, 0.22, 3.1), stripeGreen);
        greenLine.position.set(isFrontLoco ? -1.2 : 1.2, 1.72, 0);
        g.add(greenLine);

        // Aerodynamic nose
        const noseDir = isFrontLoco ? 1 : -1;
        const nose = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.2, 2.95), bodyBlue);
        nose.position.set(noseDir * 10.1, 1.96, 0);
        nose.rotation.z = -noseDir * 0.22;
        nose.castShadow = this.shadows;
        g.add(nose);

        const cabGlass = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.95, 2.55), glassMat);
        cabGlass.position.set(noseDir * 9.5, 2.7, 0);
        cabGlass.rotation.z = -noseDir * 0.42;
        g.add(cabGlass);

        // Roof & pantograph
        const roof = new THREE.Mesh(new THREE.BoxGeometry(18.5, 0.35, 2.55), roofMat);
        roof.position.set(isFrontLoco ? -0.9 : 0.9, 3.82, 0);
        g.add(roof);
        const pantoBase = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.48, 1.4), stripeGold);
        pantoBase.position.set(-noseDir * 3.5, 4.18, 0);
        g.add(pantoBase);

        // Headlights
        for (const lz of [-0.95, 0.95]) {
          const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.14, 12).rotateZ(Math.PI / 2), this.headMat);
          hl.position.set(noseDir * 11.85, 1.45, lz);
          g.add(hl);
        }
        if (isFrontLoco) {
          this.beamMesh = new THREE.Mesh(
            new THREE.ConeGeometry(3.8, 22, 16, 1, true).rotateZ(-Math.PI / 2).translate(22, 1.4, 0),
            new THREE.MeshBasicMaterial({ color: '#fff6d6', transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide }),
          );
          g.add(this.beamMesh);
        }
      } else {
        // Passenger coach
        const hull = new THREE.Mesh(new THREE.BoxGeometry(22.6, 2.7, 3.05), bodyWhite);
        hull.position.set(0, 2.25, 0);
        hull.castShadow = this.shadows;
        g.add(hull);

        const skirt = new THREE.Mesh(new THREE.BoxGeometry(22.7, 0.65, 3.09), bodyBlue);
        skirt.position.set(0, 1.24, 0);
        g.add(skirt);

        const stripe = new THREE.Mesh(new THREE.BoxGeometry(22.72, 0.2, 3.1), stripeGreen);
        stripe.position.set(0, 1.66, 0);
        g.add(stripe);

        const winBand = new THREE.Mesh(new THREE.BoxGeometry(20.6, 0.86, 3.11), glassMat);
        winBand.position.set(0, 2.52, 0);
        g.add(winBand);

        const roof = new THREE.Mesh(new THREE.BoxGeometry(22.2, 0.34, 2.65), roofMat);
        roof.position.set(0, 3.74, 0);
        g.add(roof);
      }

      this.group.add(g);
      this.cars.push({ group: g, wheels, offset: offsets[idx], isLoco });
    }
  }

  private buildCrossings() {
    // Detect every road edge segment crossing RAIL_Z
    const xs: { x: number; halfW: number }[] = [];
    for (const e of NET.edges) {
      if (e.cls === 'lane') continue;
      for (let i = 0; i < e.pts.length - 1; i++) {
        const a = e.pts[i], b = e.pts[i + 1];
        if ((a.z <= RAIL_Z && b.z >= RAIL_Z) || (b.z <= RAIL_Z && a.z >= RAIL_Z)) {
          const dz = b.z - a.z;
          const t = Math.abs(dz) > 1e-4 ? (RAIL_Z - a.z) / dz : 0.5;
          const x = a.x + (b.x - a.x) * t;
          if (!xs.some((q) => Math.abs(q.x - x) < 22)) {
            xs.push({ x, halfW: Math.max(4.5, e.width * 0.55) });
          }
        }
      }
    }

    const deckMat = new THREE.MeshStandardMaterial({ color: '#393d42', roughness: 0.85 });
    const postMat = new THREE.MeshStandardMaterial({ color: '#262b31', metalness: 0.6, roughness: 0.4 });
    const armRed = new THREE.MeshStandardMaterial({ color: '#d4362c', roughness: 0.45 });
    const armWhite = new THREE.MeshStandardMaterial({ color: '#f3f4f6', roughness: 0.45 });

    for (const c of xs) {
      const y = railSurfaceY(c.x);
      // Rubber/concrete level crossing planks flush with the rails
      const deck = new THREE.Mesh(new THREE.BoxGeometry(c.halfW * 2 + 2.5, 0.24, 3.8), deckMat);
      deck.position.set(c.x, y - 0.04, RAIL_Z);
      deck.receiveShadow = true;
      this.group.add(deck);

      const mkGate = (px: number, pz: number, rotY: number) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.5, 8), postMat);
        post.position.set(px, baseH(px, pz) + 0.75, pz);
        post.castShadow = this.shadows;
        this.group.add(post);

        const pivot = new THREE.Group();
        pivot.position.set(px, baseH(px, pz) + 1.05, pz);
        pivot.rotation.y = rotY;
        const armLen = c.halfW * 1.4;
        const segs = 5;
        for (let k = 0; k < segs; k++) {
          const seg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, armLen / segs), k % 2 === 0 ? armRed : armWhite);
          seg.position.set(0, (k + 0.5) * (armLen / segs), 0);
          seg.rotation.x = Math.PI / 2; // vertical when raised (rotation.x = 0 on pivot -> points up; lowers to +PI/2 horizontal)
          pivot.add(seg);
        }
        // Wait: make arm vertical along +Y when closedAmt=0, horizontal across road (+X local) when closedAmt=1
        pivot.clear();
        for (let k = 0; k < segs; k++) {
          const seg = new THREE.Mesh(new THREE.BoxGeometry(0.1, armLen / segs, 0.1), k % 2 === 0 ? armRed : armWhite);
          seg.position.set(0, (k + 0.5) * (armLen / segs), 0);
          pivot.add(seg);
        }
        this.group.add(pivot);

        // Warning signal pole + two alternating red lamps
        const sigPole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 2.9, 8), postMat);
        sigPole.position.set(px, baseH(px, pz) + 1.45, pz);
        this.group.add(sigPole);

        const l1 = new THREE.MeshStandardMaterial({ color: '#400', emissive: '#ff1e14', emissiveIntensity: 0 });
        const l2 = new THREE.MeshStandardMaterial({ color: '#400', emissive: '#ff1e14', emissiveIntensity: 0 });
        for (const [ox, mat] of [[-0.22, l1], [0.22, l2]] as const) {
          const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.16, 10).rotateX(Math.PI / 2), mat);
          lamp.position.set(px + ox, baseH(px, pz) + 2.65, pz);
          this.group.add(lamp);
        }
        return { pivot, l1, l2 };
      };

      const gN = mkGate(c.x - c.halfW - 1.2, RAIL_Z - 4.8, 0);
      const gS = mkGate(c.x + c.halfW + 1.2, RAIL_Z + 4.8, Math.PI);
      this.crossings.push({
        x: c.x,
        z: RAIL_Z,
        halfW: c.halfW,
        armN: gN.pivot,
        armS: gS.pivot,
        lampN1: gN.l1,
        lampN2: gN.l2,
        lampS1: gS.l1,
        lampS2: gS.l2,
        closedAmt: 0,
      });
    }
  }

  trainPos(): Vec2 {
    return { x: this.centerX, z: RAIL_Z };
  }

  update(dt: number, playerPos: Vec2, night: number) {
    // Headlight brightness at night / dusk
    const hlOn = night > 0.25 ? 2.8 : 0.6;
    this.headMat.emissiveIntensity = hlOn;
    if (this.beamMesh) this.beamMesh.visible = night > 0.25;

    // Schedule state machine: move along RAIL_Z, stop for 16s at STATION.x, turnaround off-map
    if (this.dwellTimer > 0) {
      this.dwellTimer -= dt;
      this.speed = 0;
      if (this.dwellTimer <= 0) {
        if (Math.hypot(playerPos.x - this.centerX, playerPos.z - RAIL_Z) < 420) this.onHorn?.();
      }
    } else {
      const distToStation = (STATION.x - this.centerX) * this.dir;
      let targetSpeed = 18;
      if (!this.stationServed && distToStation > -2 && distToStation < 170) {
        targetSpeed = clamp(distToStation * 0.18, 2.2, 18);
        if (distToStation <= 1.2) {
          this.centerX = STATION.x;
          this.stationServed = true;
          this.dwellTimer = 16;
          targetSpeed = 0;
          if (Math.hypot(playerPos.x - this.centerX, playerPos.z - RAIL_Z) < 420) this.onHorn?.();
        }
      }
      const accel = targetSpeed > this.speed ? 3.5 : 5.5;
      this.speed += clamp(targetSpeed - this.speed, -accel * dt, accel * dt);
      this.centerX += this.dir * this.speed * dt;

      if (this.dir > 0 && this.centerX > X_MAX) {
        this.dir = -1;
        this.stationServed = false;
      } else if (this.dir < 0 && this.centerX < X_MIN) {
        this.dir = 1;
        this.stationServed = false;
      }
    }

    // Rotate wheels
    this.wheelAngle += (this.dir * this.speed * dt) / 0.46;

    // Position all train cars along rails + collect physical collision obstacles
    this.obstacles.length = 0;
    for (const car of this.cars) {
      const cx = this.centerX + car.offset;
      const yF = railSurfaceY(cx + 8);
      const yB = railSurfaceY(cx - 8);
      const y = (yF + yB) * 0.5;
      const pitch = Math.atan2(yF - yB, 16);
      car.group.position.set(cx, y, RAIL_Z);
      car.group.rotation.set(0, 0, pitch);
      for (const w of car.wheels) w.rotation.z = -this.wheelAngle;

      // Solid collision points along each car
      for (const dx of [-9, -3, 3, 9]) {
        this.obstacles.push({ x: cx + dx, z: RAIL_Z, r: 1.9 });
      }
    }

    // Update automated road crossings
    this.blinkPhase = (this.blinkPhase + dt * 5.2) % (Math.PI * 2);
    const b1 = Math.sin(this.blinkPhase) > 0 ? 2.4 : 0.05;
    const b2 = Math.sin(this.blinkPhase) <= 0 ? 2.4 : 0.05;
    this.trafficBlockers.length = 0;

    for (const cr of this.crossings) {
      const approaching = Math.abs(this.centerX - cr.x) < 155;
      const target = approaching ? 1 : 0;
      cr.closedAmt += clamp(target - cr.closedAmt, -dt * 1.1, dt * 1.1);
      const angle = (cr.closedAmt * Math.PI) / 2;
      cr.armN.rotation.z = -angle;
      cr.armS.rotation.z = -angle;

      const warnOn = approaching || cr.closedAmt > 0.05;
      cr.lampN1.emissiveIntensity = warnOn ? b1 : 0;
      cr.lampN2.emissiveIntensity = warnOn ? b2 : 0;
      cr.lampS1.emissiveIntensity = warnOn ? b1 : 0;
      cr.lampS2.emissiveIntensity = warnOn ? b2 : 0;

      if (warnOn) {
        this.trafficBlockers.push(
          { x: cr.x - 1.8, z: RAIL_Z - 6.5, r: 4.5 },
          { x: cr.x + 1.8, z: RAIL_Z + 6.5, r: 4.5 },
        );
      }
    }
  }
}
