export interface Box {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  h: number;
  /** world-space bottom and top Y when height-aware */
  y0?: number;
  y1?: number;
  /** true if player can walk on top of y1 */
  walkable?: boolean;
  /** pitched roof ridge height above y1 along local Z = 0 */
  ridge?: number;
  /** overhead slab (carport/ayvon roof) that cars/walkers pass underneath */
  elevated?: boolean;
  /** oriented box (rotated buildings): centre, cos/sin of the frame rotation, half extents */
  obb?: { cx: number; cz: number; c: number; s: number; hw: number; hd: number };
  cells?: number[];
}

export interface Ladder {
  id: number;
  x: number;
  z: number;
  minY: number;
  maxY: number;
  topX: number;
  topZ: number;
  active: boolean;
}

export interface BoxOpts {
  y0?: number;
  y1?: number;
  walkable?: boolean;
  ridge?: number;
  elevated?: boolean;
}

export interface Contact {
  nx: number;
  nz: number;
  depth: number;
}

const CELL = 12;

/**
 * Lightweight 2.5D collision: buildings, walls, trunks and poles are
 * axis-aligned or oriented boxes in a spatial hash, plus walkable roof slabs and climbable ladders.
 */
export class CollisionWorld {
  boxes: Box[] = [];
  ladders: Ladder[] = [];
  private grid = new Map<number, number[]>();
  private stamp: Uint32Array = new Uint32Array(0);
  private tick = 1;

  private key(cx: number, cz: number) {
    return (cx + 4096) * 8192 + (cz + 4096);
  }

  /** returns the box id (use disable(id) to remove it, e.g. when a parked car drives away) */
  add(minX: number, minZ: number, maxX: number, maxZ: number, h = 3, opts?: BoxOpts): number {
    const id = this.boxes.length;
    this.boxes.push({
      minX: Math.min(minX, maxX),
      maxX: Math.max(minX, maxX),
      minZ: Math.min(minZ, maxZ),
      maxZ: Math.max(minZ, maxZ),
      h,
      ...(opts ?? {}),
    });
    const b = this.boxes[id];
    b.cells = [];
    for (let cx = Math.floor(b.minX / CELL); cx <= Math.floor(b.maxX / CELL); cx++) {
      for (let cz = Math.floor(b.minZ / CELL); cz <= Math.floor(b.maxZ / CELL); cz++) {
        const k = this.key(cx, cz);
        let list = this.grid.get(k);
        if (!list) this.grid.set(k, (list = []));
        list.push(id);
        b.cells.push(k);
      }
    }
    return id;
  }

  /** rotated box: (cx, cz) centre, half sizes along the frame’s local x / z, frame rotation */
  addOBB(cx: number, cz: number, hw: number, hd: number, rot: number, h = 3, opts?: BoxOpts): number {
    const c = Math.cos(rot), s = Math.sin(rot);
    if (!opts?.ridge && (Math.abs(s) < 1e-3 || Math.abs(c) < 1e-3)) {
      const sw = Math.abs(s) > 0.5;
      return this.addCentered(cx, cz, (sw ? hd : hw) * 2, (sw ? hw : hd) * 2, h, opts);
    }
    const ex = Math.abs(c) * hw + Math.abs(s) * hd, ez = Math.abs(s) * hw + Math.abs(c) * hd;
    const id = this.add(cx - ex, cz - ez, cx + ex, cz + ez, h, opts);
    this.boxes[id].obb = { cx, cz, c, s, hw, hd };
    return id;
  }

  /** register a climbable vertical roof ladder; returns a negative id compatible with remove(id) */
  addLadder(l: Omit<Ladder, 'id' | 'active'>): number {
    const idx = this.ladders.length;
    const id = -(idx + 1);
    this.ladders.push({ ...l, id, active: true });
    return id;
  }

  /** remove a box or ladder completely (streamed chunks) */
  remove(id: number) {
    if (id < 0) {
      const idx = -id - 1;
      if (this.ladders[idx]) this.ladders[idx].active = false;
      return;
    }
    const b = this.boxes[id];
    if (!b) return;
    b.h = -1;
    for (const k of b.cells ?? []) {
      const list = this.grid.get(k);
      if (!list) continue;
      const i = list.indexOf(id);
      if (i >= 0) list.splice(i, 1);
      if (!list.length) this.grid.delete(k);
    }
    b.cells = [];
  }

  disable(id: number) {
    if (id < 0) {
      const idx = -id - 1;
      if (this.ladders[idx]) this.ladders[idx].active = false;
      return;
    }
    if (this.boxes[id]) this.boxes[id].h = -1;
  }

  /** centre-based helper */
  addCentered(cx: number, cz: number, w: number, d: number, h = 3, opts?: BoxOpts): number {
    return this.add(cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2, h, opts);
  }

  query(minX: number, minZ: number, maxX: number, maxZ: number, out: Box[] = []): Box[] {
    out.length = 0;
    if (this.stamp.length < this.boxes.length) this.stamp = new Uint32Array(this.boxes.length + 256);
    this.tick++;
    for (let cx = Math.floor(minX / CELL); cx <= Math.floor(maxX / CELL); cx++) {
      for (let cz = Math.floor(minZ / CELL); cz <= Math.floor(maxZ / CELL); cz++) {
        const list = this.grid.get(this.key(cx, cz));
        if (!list) continue;
        for (const id of list) {
          if (this.stamp[id] === this.tick) continue;
          this.stamp[id] = this.tick;
          const b = this.boxes[id];
          if (b.maxX < minX || b.minX > maxX || b.maxZ < minZ || b.minZ > maxZ) continue;
          out.push(b);
        }
      }
    }
    return out;
  }

  private tmp: Box[] = [];

  /** highest walkable roof/slab surface reachable at (x, z) from footY (-Infinity if none) */
  surfaceHeight(x: number, z: number, footY: number): number {
    const list = this.query(x - 0.22, z - 0.22, x + 0.22, z + 0.22, this.tmp);
    let best = -Infinity;
    for (const b of list) {
      if (b.h < 0.05 || !b.walkable || b.y1 === undefined) continue;
      // Require tight footprint when the slab is higher than a normal curb so adjacent walls don't pop the player up
      const pad = b.y1 - footY > 0.25 ? 0.03 : 0.16;
      let sy = b.y1;
      if (b.obb) {
        const o = b.obb;
        const dx = x - o.cx, dz = z - o.cz;
        const lx = dx * o.c - dz * o.s, lz = dx * o.s + dz * o.c;
        if (Math.abs(lx) > o.hw + pad || Math.abs(lz) > o.hd + pad) continue;
        if (b.ridge && b.ridge > 0) {
          const t = Math.min(1, Math.abs(lz) / Math.max(0.1, o.hd));
          sy = b.y1 + (1 - t) * b.ridge;
        }
      } else {
        if (x < b.minX - pad || x > b.maxX + pad || z < b.minZ - pad || z > b.maxZ + pad) continue;
      }
      const maxStep = footY > 0.5 ? 0.58 : 0.45;
      if (sy <= footY + maxStep && sy > best) best = sy;
    }
    return best;
  }

  /** nearest active ladder within horizontal radius `r` and vertical span */
  nearestLadder(x: number, z: number, footY: number, r = 0.95): Ladder | null {
    let best: Ladder | null = null;
    let bd = r * r;
    for (const l of this.ladders) {
      if (!l.active) continue;
      if (footY < l.minY - 0.8 || footY > l.maxY + 0.65) continue;
      const d = (l.x - x) * (l.x - x) + (l.z - z) * (l.z - z);
      if (d < bd) { bd = d; best = l; }
    }
    return best;
  }

  /** push a circle out of all boxes; returns the deepest contact (or null). Pass footY + baseGroundY for 3D roof-aware player collision */
  resolveCircle(p: { x: number; z: number }, r: number, footY?: number, baseGroundY = 0, maxStepPush = Infinity): Contact | null {
    let deepest: Contact | null = null;
    for (let iter = 0; iter < 2; iter++) {
      const list = this.query(p.x - r, p.z - r, p.x + r, p.z + r, this.tmp);
      for (const b of list) {
        if (b.h < 0.05) continue;
        if (footY === undefined) {
          if (b.elevated) continue;
        } else {
          const top = b.y1 !== undefined ? b.y1 : baseGroundY + b.h;
          const bot = b.y0 !== undefined ? b.y0 : baseGroundY;
          if (footY >= top - 0.35) continue;
          if (footY + 1.65 <= bot) continue;
        }
        if (b.obb) {
          const o = b.obb;
          const dx0 = p.x - o.cx, dz0 = p.z - o.cz;
          const lx = dx0 * o.c - dz0 * o.s, lz = dx0 * o.s + dz0 * o.c;
          const qx = Math.max(-o.hw, Math.min(lx, o.hw)), qz = Math.max(-o.hd, Math.min(lz, o.hd));
          let ux = lx - qx, uz = lz - qz;
          let dd = Math.hypot(ux, uz);
          let depth: number;
          if (dd < 1e-6) {
            const ax = o.hw - Math.abs(lx), az = o.hd - Math.abs(lz);
            if (ax < az) { ux = Math.sign(lx) || 1; uz = 0; depth = ax + r; } else { ux = 0; uz = Math.sign(lz) || 1; depth = az + r; }
          } else {
            if (dd >= r) continue;
            depth = r - dd;
            ux /= dd;
            uz /= dd;
          }
          const push = Math.min(depth, maxStepPush);
          const wx = ux * o.c + uz * o.s, wz = -ux * o.s + uz * o.c;
          p.x += wx * push;
          p.z += wz * push;
          if (!deepest || depth > deepest.depth) deepest = { nx: wx, nz: wz, depth };
          continue;
        }
        const qx = Math.max(b.minX, Math.min(p.x, b.maxX));
        const qz = Math.max(b.minZ, Math.min(p.z, b.maxZ));
        let dx = p.x - qx;
        let dz = p.z - qz;
        let d = Math.hypot(dx, dz);
        let depth: number;
        if (d < 1e-6) {
          // centre inside the box: push along the shallowest axis
          const l = p.x - b.minX, rr = b.maxX - p.x, t = p.z - b.minZ, bb = b.maxZ - p.z;
          const m = Math.min(l, rr, t, bb);
          if (m === l) { dx = -1; dz = 0; } else if (m === rr) { dx = 1; dz = 0; } else if (m === t) { dx = 0; dz = -1; } else { dx = 0; dz = 1; }
          depth = m + r;
          d = 1;
        } else {
          if (d >= r) continue;
          depth = r - d;
          dx /= d;
          dz /= d;
          d = 1;
        }
        const push = Math.min(depth, maxStepPush);
        p.x += dx * push;
        p.z += dz * push;
        if (!deepest || depth > deepest.depth) deepest = { nx: dx, nz: dz, depth };
      }
    }
    return deepest;
  }

  /** distance along the ray to the first box (2D), or maxDist */
  raycast(ox: number, oz: number, dx: number, dz: number, maxDist: number, minHeight = 0): number {
    const ex = ox + dx * maxDist;
    const ez = oz + dz * maxDist;
    const list = this.query(Math.min(ox, ex), Math.min(oz, ez), Math.max(ox, ex), Math.max(oz, ez), this.tmp);
    let best = maxDist;
    for (const b of list) {
      if (b.h < minHeight) continue;
      if (b.obb) {
        const o = b.obb;
        const lox = (ox - o.cx) * o.c - (oz - o.cz) * o.s, loz = (ox - o.cx) * o.s + (oz - o.cz) * o.c;
        const ldx = dx * o.c - dz * o.s, ldz = dx * o.s + dz * o.c;
        let a0 = 0, a1 = best, hit = true;
        for (const [p0, dd, e] of [[lox, ldx, o.hw], [loz, ldz, o.hd]] as const) {
          if (Math.abs(dd) < 1e-9) { if (p0 < -e || p0 > e) hit = false; continue; }
          let a = (-e - p0) / dd, c2 = (e - p0) / dd;
          if (a > c2) [a, c2] = [c2, a];
          a0 = Math.max(a0, a);
          a1 = Math.min(a1, c2);
        }
        if (hit && a0 <= a1 && a0 < best && a0 > 0) best = a0;
        continue;
      }
      let t0 = 0;
      let t1 = best;
      if (Math.abs(dx) < 1e-9) {
        if (ox < b.minX || ox > b.maxX) continue;
      } else {
        let a = (b.minX - ox) / dx, c = (b.maxX - ox) / dx;
        if (a > c) [a, c] = [c, a];
        t0 = Math.max(t0, a);
        t1 = Math.min(t1, c);
      }
      if (Math.abs(dz) < 1e-9) {
        if (oz < b.minZ || oz > b.maxZ) continue;
      } else {
        let a = (b.minZ - oz) / dz, c = (b.maxZ - oz) / dz;
        if (a > c) [a, c] = [c, a];
        t0 = Math.max(t0, a);
        t1 = Math.min(t1, c);
      }
      if (t0 <= t1 && t0 < best && t0 > 0) best = t0;
    }
    return best;
  }
}
