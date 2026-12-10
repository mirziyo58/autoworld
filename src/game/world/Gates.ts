import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { CollisionWorld } from '@/game/physics/collision';
import { NET, frameToWorld, type Lot } from './guzor/network';
import { HOUSE_GATE_W, HOUSE_WALL_Z, houseGateX } from './cityLayout';
import type { Vec2 } from '@/types';

/** one courtyard gate (two steel leaves hinged on the brick pillars) */
export interface GateState {
  id: number;
  lot: Lot;
  /** hinge points (world) */
  hl: Vec2;
  hr: Vec2;
  center: Vec2;
  rot: number;
  open: boolean;
  /** 0 = closed … 1 = fully open (animated) */
  t: number;
  mat: number;
  home: boolean;
  colIds: number[];
  colKey: string;
}

const LEAF_W = HOUSE_GATE_W / 2 - 0.03;
const LEAF_H = 2.5;
const SHOW_R = 170;
const COL_R = 60;
const MAX_LEAVES = 600;
const hash = (n: number) => { const h = Math.sin(n * 91.345 + 3.17) * 43758.5453; return h - Math.floor(h); };

/**
 * Functional courtyard gates for every house lot: instanced leaves (one draw call per gate colour),
 * open/close animation, collision that follows the leaves, and persistent per-lot state.
 */
export class Gates {
  readonly group = new THREE.Group();
  readonly list: GateState[] = [];
  private byLot = new Map<number, GateState>();
  private meshes: THREE.InstancedMesh[] = [];
  private frames: THREE.InstancedMesh;
  private visible: GateState[] = [];
  private refresh = 0;
  private dummy = new THREE.Object3D();
  /** lots whose state differs from the default (saved) */
  private changed = new Map<number, boolean>();
  onToggle: ((g: GateState) => void) | null = null;

  constructor(private col: CollisionWorld, mats: THREE.Material[], frameMat: THREE.Material) {
    for (const L of NET.lots) {
      if (L.kind !== 'house') continue;
      const gx = houseGateX(L.id, L.w, !!L.home);
      const g: GateState = {
        id: L.id, lot: L, rot: L.rot, home: !!L.home,
        hl: frameToWorld(L.ox, L.oz, L.rot, gx + 0.02, HOUSE_WALL_Z),
        hr: frameToWorld(L.ox, L.oz, L.rot, gx + HOUSE_GATE_W - 0.02, HOUSE_WALL_Z),
        center: frameToWorld(L.ox, L.oz, L.rot, gx + HOUSE_GATE_W / 2, HOUSE_WALL_Z),
        open: false, t: 0, mat: Math.floor(hash(L.id) * mats.length), colIds: [], colKey: '',
      };
      g.open = this.defaultOpen(g);
      g.t = g.open ? 1 : 0;
      this.list.push(g);
      this.byLot.set(L.id, g);
    }
    // the right leaf is the same geometry turned by 180°
    // sheet-steel panel in a welded tube frame with a row of pickets on top (one extra draw call for all frames)
    const leaf = new THREE.BoxGeometry(LEAF_W - 0.08, 2.02, 0.03).translate(LEAF_W / 2, 0.11 + 1.01, 0);
    const bar = (w: number, h: number, d: number, x: number, y: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, 0);
    const parts = [
      bar(LEAF_W, 0.06, 0.07, LEAF_W / 2, 0.09), bar(LEAF_W, 0.06, 0.07, LEAF_W / 2, 2.16), bar(LEAF_W, 0.05, 0.07, LEAF_W / 2, LEAF_H + 0.035),
      bar(0.06, LEAF_H, 0.07, 0.03, 0.06 + LEAF_H / 2), bar(0.06, LEAF_H, 0.07, LEAF_W - 0.03, 0.06 + LEAF_H / 2),
      bar(LEAF_W - 0.1, 0.045, 0.055, LEAF_W / 2, 1.12),
    ];
    for (let x = 0.17; x < LEAF_W - 0.1; x += 0.145) parts.push(bar(0.022, 0.36, 0.022, x, 2.19 + 0.18));
    const frame = mergeGeometries(parts)!;
    this.frames = new THREE.InstancedMesh(frame, frameMat, MAX_LEAVES);
    this.frames.count = 0;
    this.frames.castShadow = true;
    this.frames.frustumCulled = false;
    this.group.add(this.frames);
    for (const m of mats) {
      const im = new THREE.InstancedMesh(leaf, m, MAX_LEAVES);
      im.count = 0;
      im.castShadow = true;
      im.receiveShadow = true;
      im.frustumCulled = false;
      this.meshes.push(im);
      this.group.add(im);
    }
  }

  private defaultOpen(g: GateState) {
    return g.home ? false : hash(g.id * 7 + 1) < 0.3;
  }

  /** saved per-lot state that differs from the default */
  get saveState(): Record<string, boolean> {
    return Object.fromEntries([...this.changed].map(([k, v]) => [String(k), v]));
  }

  loadState(s: Record<string, boolean> | undefined) {
    this.changed.clear();
    for (const g of this.list) {
      const v = s?.[String(g.id)];
      g.open = typeof v === 'boolean' ? v : this.defaultOpen(g);
      if (typeof v === 'boolean' && v !== this.defaultOpen(g)) this.changed.set(g.id, v);
      g.t = g.open ? 1 : 0;
      for (const id of g.colIds) this.col.remove(id);
      g.colIds = [];
      g.colKey = '';
    }
    this.refresh = 0;
  }

  /** nearest gate within `r` metres */
  nearest(p: Vec2, r: number, only?: (g: GateState) => boolean): GateState | null {
    let best: GateState | null = null, bd = r * r;
    for (const g of this.visible) {
      if (only && !only(g)) continue;
      const d = (g.center.x - p.x) ** 2 + (g.center.z - p.z) ** 2;
      if (d < bd) { bd = d; best = g; }
    }
    return best;
  }

  toggle(g: GateState) {
    g.open = !g.open;
    if (g.open === this.defaultOpen(g)) this.changed.delete(g.id);
    else this.changed.set(g.id, g.open);
    this.onToggle?.(g);
  }

  update(dt: number, p: Vec2) {
    this.refresh -= dt;
    if (this.refresh <= 0) {
      this.refresh = 1.5;
      const next = this.list.filter((g) => (g.center.x - p.x) ** 2 + (g.center.z - p.z) ** 2 < SHOW_R * SHOW_R);
      for (const g of this.visible) if (!next.includes(g)) this.syncCollision(g, false);
      this.visible = next;
    }
    const counts = this.meshes.map(() => 0);
    let nf = 0;
    for (const g of this.visible) {
      const target = g.open ? 1 : 0;
      if (g.t !== target) g.t = target > g.t ? Math.min(1, g.t + dt / 1.3) : Math.max(0, g.t - dt / 1.3);
      this.syncCollision(g, (g.center.x - p.x) ** 2 + (g.center.z - p.z) ** 2 < COL_R * COL_R);
      const im = this.meshes[g.mat];
      const ease = g.t * g.t * (3 - 2 * g.t);
      const a = ease * (Math.PI / 2);
      for (const [h, ang] of [[g.hl, g.rot - a], [g.hr, g.rot + Math.PI + a]] as const) {
        const i = counts[g.mat]++;
        if (i >= MAX_LEAVES) continue;
        this.dummy.position.set(h.x, g.lot.gy, h.z);
        this.dummy.rotation.set(0, ang, 0);
        this.dummy.updateMatrix();
        im.setMatrixAt(i, this.dummy.matrix);
        if (nf < MAX_LEAVES) this.frames.setMatrixAt(nf++, this.dummy.matrix);
      }
    }
    this.frames.count = nf;
    this.frames.instanceMatrix.needsUpdate = true;
    this.meshes.forEach((im, k) => { im.count = Math.min(MAX_LEAVES, counts[k]); im.instanceMatrix.needsUpdate = true; });
  }

  /** closed: one box across the opening; open or swinging: two thin boxes along the swung leaves */
  private syncCollision(g: GateState, near: boolean) {
    const key = !near ? '' : g.t <= 0.02 ? 'closed' : 'open';
    if (key === g.colKey) return;
    for (const id of g.colIds) this.col.remove(id);
    g.colIds = [];
    g.colKey = key;
    if (!key) return;
    if (key === 'closed') {
      g.colIds.push(this.col.addOBB(g.center.x, g.center.z, HOUSE_GATE_W / 2, 0.15, g.rot, LEAF_H));
      return;
    }
    const L = g.lot, gx = houseGateX(L.id, L.w, !!L.home);
    for (const lx of [gx + 0.07, gx + HOUSE_GATE_W - 0.07]) {
      const c = frameToWorld(L.ox, L.oz, L.rot, lx, HOUSE_WALL_Z + 0.2 + LEAF_W / 2);
      g.colIds.push(this.col.addOBB(c.x, c.z, 0.06, LEAF_W / 2, g.rot, LEAF_H));
    }
  }

  /** courtyard parking pad of a lot (world-space test) */
  inPad(lotId: number, p: Vec2) {
    const L = this.byLot.get(lotId)?.lot;
    if (!L) return false;
    const gx = houseGateX(L.id, L.w, !!L.home);
    const dx = p.x - L.ox, dz = p.z - L.oz, c = Math.cos(L.rot), s = Math.sin(L.rot);
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    return lx > gx - 0.6 && lx < gx + HOUSE_GATE_W + 0.6 && lz > HOUSE_WALL_Z + 0.4 && lz < HOUSE_WALL_Z + 7.4;
  }
}
