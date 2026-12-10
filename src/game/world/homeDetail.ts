import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Milestone D — hand-built detail for Joshqin's courtyard (hovli), all procedural and original:
 *  - ayvon: turned and fluted wooden columns with capitals and stepped brackets, a beam with a painted girih frieze,
 *    a vassa ceiling (poles over painted boards) and a terracotta-tiled supa,
 *  - a carved double door (canvas carving + bump map),
 *  - a dense grape vine (tok) over the pergola: instanced leaf cards, hanging fringe, grape bunches, twisted trunks,
 *  - courtyard ground: herringbone brick paving, a lawn strip with grass tufts, a small concrete aryk with water,
 *  - evening lights: pendant lamps, wall sconces, gate-pillar lanterns and additive light pools (no real lights,
 *    so the MX350 target pays no per-fragment light cost).
 * Coordinates are in the home lot frame (x along the street, z into the lot, y up from the lot ground).
 */

type Mats = Record<string, THREE.Material | undefined>;

export interface CourtyardLayout {
  w: number;
  /** house facade z */
  front: number;
  /** ayvon column line z */
  az: number;
  wallZ: number;
  gateW: number;
  trellis: { x: number; z: number; tw: number };
}

export interface CourtyardParts {
  root: THREE.Group;
  leafMat: THREE.MeshStandardMaterial;
  tuftMat: THREE.MeshStandardMaterial;
  leaves: THREE.Object3D;
  bunches: THREE.Object3D;
  glass: THREE.MeshStandardMaterial;
  pools: THREE.Mesh;
  /** triangles added (for the performance report) */
  triangles: number;
}

const ni = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g);
const merge = (parts: THREE.BufferGeometry[]) => mergeGeometries(parts.map(ni))!;
/** box with its BOTTOM at y */
const bx = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z);

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ------------------------------------------------------------------ canvas textures (original patterns)
function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { c, x: c.getContext('2d')! };
}
function tex(c: HTMLCanvasElement, srgb = true, repeat = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
function star(x: CanvasRenderingContext2D, cx: number, cy: number, R: number, r: number, rot = 0, n = 8) {
  x.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i * Math.PI) / n, k = i % 2 ? r : R;
    x.lineTo(cx + Math.cos(a) * k, cy + Math.sin(a) * k);
  }
  x.closePath();
}
function diamond(x: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number) {
  x.beginPath();
  x.moveTo(cx, cy - ry);
  x.lineTo(cx + rx, cy);
  x.lineTo(cx, cy + ry);
  x.lineTo(cx - rx, cy);
  x.closePath();
}
function speckle(x: CanvasRenderingContext2D, w: number, h: number, n: number, seed: number, a = 0.08) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    x.fillStyle = r() < 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,240,220,${a})`;
    x.fillRect(r() * w, r() * h, 1 + r() * 1.5, 1 + r() * 1.5);
  }
}

/** painted girih band for the ayvon beam and the door transom: 512 px = 1.44 m */
function friezeTexture() {
  const { c, x } = canvas(512, 64);
  x.fillStyle = '#1f3e6c';
  x.fillRect(0, 0, 512, 64);
  x.fillStyle = '#d8a242';
  x.fillRect(0, 0, 512, 6);
  x.fillRect(0, 58, 512, 6);
  x.fillStyle = '#6e2619';
  x.fillRect(0, 6, 512, 2);
  x.fillRect(0, 56, 512, 2);
  for (let i = -1; i <= 4; i++) {
    const cx = 64 + i * 128;
    x.strokeStyle = '#efe4c8';
    x.lineWidth = 3;
    for (const s of [1, -1]) {
      x.beginPath();
      x.moveTo(cx + 20, 32);
      x.lineTo(cx + 44, 32 - 16 * s);
      x.lineTo(cx + 84, 32 + 16 * s);
      x.lineTo(cx + 108, 32);
      x.stroke();
    }
    x.fillStyle = '#b8342a';
    diamond(x, cx + 64, 32, 8, 8);
    x.fill();
    star(x, cx, 32, 23, 13);
    x.fillStyle = '#d8a242';
    x.fill();
    x.strokeStyle = '#5a2412';
    x.lineWidth = 1.5;
    x.stroke();
    star(x, cx, 32, 14, 8, Math.PI / 8);
    x.fillStyle = '#b8342a';
    x.fill();
    x.beginPath();
    x.arc(cx, 32, 4.5, 0, Math.PI * 2);
    x.fillStyle = '#f3ead2';
    x.fill();
  }
  return tex(c);
}

/** vassa ceiling boards between the poles: 256 px across = 0.6 m (two boards), full ceiling depth along v */
function ceilingTexture() {
  const { c, x } = canvas(256, 512);
  for (let b = 0; b < 2; b++) {
    const x0 = b * 128;
    x.fillStyle = b ? '#eadcbd' : '#e2d0ab';
    x.fillRect(x0, 0, 128, 512);
    x.fillStyle = '#c0892f';
    x.fillRect(x0 + 16, 0, 3, 512);
    x.fillRect(x0 + 109, 0, 3, 512);
    for (let k = 0, y = 62; y < 460; k++, y += 44) {
      const cx = x0 + 64;
      if ((k + b) % 2) {
        x.fillStyle = b ? '#2f6f8f' : '#3b7f74';
        diamond(x, cx, y, 22, 15);
        x.fill();
        x.fillStyle = '#efe4c8';
        diamond(x, cx, y, 8, 5);
        x.fill();
      } else {
        star(x, cx, y, 16, 9);
        x.fillStyle = '#b5482c';
        x.fill();
        x.beginPath();
        x.arc(cx, y, 4, 0, Math.PI * 2);
        x.fillStyle = '#e8c35a';
        x.fill();
      }
      // small islimi tendrils between motifs
      x.strokeStyle = '#3b6f5a';
      x.lineWidth = 2;
      for (const s of [-1, 1]) {
        x.beginPath();
        x.moveTo(cx, y + 18);
        x.quadraticCurveTo(cx + 20 * s, y + 22, cx + 6 * s, y + 30);
        x.stroke();
      }
    }
  }
  for (const y0 of [0, 476]) {
    x.fillStyle = '#2f5f8a';
    x.fillRect(0, y0, 256, 36);
    x.fillStyle = '#d8a242';
    for (let i = 0; i < 16; i++) {
      x.beginPath();
      x.moveTo(i * 16, y0 + 30);
      x.lineTo(i * 16 + 8, y0 + 8);
      x.lineTo(i * 16 + 16, y0 + 30);
      x.closePath();
      x.fill();
    }
  }
  // shade where the poles sit (u = 0 and 0.5)
  x.fillStyle = 'rgba(60,35,15,0.55)';
  x.fillRect(0, 0, 6, 512);
  x.fillRect(122, 0, 12, 512);
  x.fillRect(250, 0, 6, 512);
  speckle(x, 256, 512, 900, 4, 0.05);
  return tex(c);
}

/** terracotta supa tiles with small glazed diamonds: 256 px = 1.2 m */
function tileTexture() {
  const { c, x } = canvas(256, 256), r = rng(11);
  x.fillStyle = '#cdb898';
  x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    x.fillStyle = `hsl(${15 + r() * 10}, ${40 + r() * 14}%, ${40 + r() * 9}%)`;
    x.fillRect(i * 64 + 2, j * 64 + 2, 60, 60);
    const g = x.createRadialGradient(i * 64 + 32, j * 64 + 32, 4, i * 64 + 32, j * 64 + 32, 46);
    g.addColorStop(0, 'rgba(255,230,200,0.10)');
    g.addColorStop(1, 'rgba(40,20,10,0.2)');
    x.fillStyle = g;
    x.fillRect(i * 64 + 2, j * 64 + 2, 60, 60);
  }
  speckle(x, 256, 256, 1600, 12);
  for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) {
    x.fillStyle = (i + j) % 2 ? '#2e6c9a' : '#2f8a86';
    diamond(x, i * 64, j * 64, 8, 8);
    x.fill();
  }
  return tex(c);
}

/** one carved door leaf (2.14 m × 0.8 m): colour or height map */
function drawDoor(x: CanvasRenderingContext2D, w: number, h: number, hm: boolean) {
  const C = hm
    ? { base: '#7a7a7a', frame: '#c8c8c8', groove: '#202020', panel: '#5c5c5c', orn: '#ececec', inner: '#3a3a3a' }
    : { base: '#6b3f21', frame: '#7c4a27', groove: '#2b170a', panel: '#5b3419', orn: '#a06a37', inner: '#3e2310' };
  x.fillStyle = C.base;
  x.fillRect(0, 0, w, h);
  if (!hm) {
    const r = rng(5);
    for (let i = 0; i < 90; i++) {
      x.strokeStyle = `rgba(${30 + r() * 30},${14 + r() * 10},4,${0.12 + r() * 0.2})`;
      x.lineWidth = 1 + r() * 2;
      const px = r() * w;
      x.beginPath();
      x.moveTo(px, 0);
      x.bezierCurveTo(px + (r() - 0.5) * 14, h * 0.3, px + (r() - 0.5) * 14, h * 0.7, px + (r() - 0.5) * 10, h);
      x.stroke();
    }
  }
  x.fillStyle = C.frame;
  x.fillRect(0, 0, w, 18);
  x.fillRect(0, h - 18, w, 18);
  x.fillRect(0, 0, 18, h);
  x.fillRect(w - 18, 0, 18, h);
  const panels: [number, number, number, number][] = [[30, 34, w - 60, 150], [30, 214, w - 60, 296], [30, 544, w - 60, 130]];
  panels.forEach(([px, py, pw, ph], k) => {
    x.fillStyle = C.groove;
    x.fillRect(px - 5, py - 5, pw + 10, ph + 10);
    x.fillStyle = C.panel;
    x.fillRect(px, py, pw, ph);
    if (!hm) {
      x.fillStyle = 'rgba(255,220,170,0.18)';
      x.fillRect(px, py, pw, 4);
      x.fillRect(px, py, 4, ph);
      x.fillStyle = 'rgba(0,0,0,0.3)';
      x.fillRect(px, py + ph - 4, pw, 4);
      x.fillRect(px + pw - 4, py, 4, ph);
    }
    const cx = px + pw / 2, cy = py + ph / 2, m = Math.min(pw, ph);
    if (k === 1) {
      // girih lattice behind a central star
      x.save();
      x.beginPath();
      x.rect(px + 8, py + 8, pw - 16, ph - 16);
      x.clip();
      x.strokeStyle = C.orn;
      x.lineWidth = 6;
      for (let d = -ph; d < pw + ph; d += 48) {
        x.beginPath();
        x.moveTo(px + d, py);
        x.lineTo(px + d + ph, py + ph);
        x.stroke();
        x.beginPath();
        x.moveTo(px + d + ph, py);
        x.lineTo(px + d, py + ph);
        x.stroke();
      }
      x.restore();
      star(x, cx, cy, 46, 26);
      x.fillStyle = C.groove;
      x.fill();
      star(x, cx, cy, 40, 22);
      x.fillStyle = C.orn;
      x.fill();
      star(x, cx, cy, 26, 14, Math.PI / 8);
      x.fillStyle = C.inner;
      x.fill();
      x.beginPath();
      x.arc(cx, cy, 8, 0, Math.PI * 2);
      x.fillStyle = C.orn;
      x.fill();
    } else {
      star(x, cx, cy, m * 0.38, m * 0.21);
      x.fillStyle = C.orn;
      x.fill();
      star(x, cx, cy, m * 0.23, m * 0.13, Math.PI / 8);
      x.fillStyle = C.inner;
      x.fill();
      x.beginPath();
      x.arc(cx, cy, 6, 0, Math.PI * 2);
      x.fillStyle = C.orn;
      x.fill();
      for (const [qx, qy] of [[px + 14, py + 14], [px + pw - 14, py + 14], [px + 14, py + ph - 14], [px + pw - 14, py + ph - 14]]) {
        x.beginPath();
        x.arc(qx, qy, 7, 0, Math.PI * 2);
        x.fill();
      }
    }
  });
  if (!hm) {
    // brass ring handle on the meeting edge
    x.strokeStyle = '#c9a246';
    x.lineWidth = 5;
    x.beginPath();
    x.arc(w - 34, 527, 13, 0, Math.PI * 2);
    x.stroke();
    x.fillStyle = '#e0bd62';
    x.beginPath();
    x.arc(w - 34, 512, 6, 0, Math.PI * 2);
    x.fill();
  }
}

/** herringbone brick paving: 512 px = 0.8 m (bricks 0.2 × 0.1 m), seamless */
function drawBricks(x: CanvasRenderingContext2D, hm: boolean) {
  const S = 512, u = 64;
  x.fillStyle = hm ? '#161616' : '#b4a184';
  x.fillRect(0, 0, S, S);
  const mod = (n: number) => ((n % 8) + 8) % 8;
  const hash = (a: number, b: number, o: number) => {
    const h = Math.sin(mod(a) * 12.9898 + mod(b) * 78.233 + o * 37.719) * 43758.5453;
    return h - Math.floor(h);
  };
  const brick = (bxu: number, byu: number, bw: number, bh: number, o: number) => {
    const v = hash(bxu, byu, o), v2 = (v * 7.13) % 1;
    const X = bxu * u + 3, Y = byu * u + 3, W = bw * u - 6, H = bh * u - 6;
    x.fillStyle = hm ? `rgb(${(175 + v * 50) | 0},${(175 + v * 50) | 0},${(175 + v * 50) | 0})` : `hsl(${12 + v * 14}, ${36 + v2 * 20}%, ${34 + v2 * 14}%)`;
    x.fillRect(X, Y, W, H);
    if (!hm) {
      x.fillStyle = 'rgba(255,225,190,0.10)';
      x.fillRect(X, Y, W, 3);
      x.fillStyle = 'rgba(0,0,0,0.16)';
      x.fillRect(X, Y + H - 3, W, 3);
    }
  };
  // 90° herringbone: H bricks at (k + 4m, k), V bricks at (k + 2 + 4m, k - 1) — period 4 units in x and y
  for (let k = -12; k <= 12; k++) for (let m = -7; m <= 7; m++) {
    brick(k + 4 * m, k, 2, 1, 0);
    brick(k + 2 + 4 * m, k - 1, 1, 2, 1);
  }
  if (!hm) speckle(x, S, S, 2600, 9, 0.07);
}

/** cluster of grape leaves with alpha: one leaf card */
function vineLeafTexture() {
  const { c, x } = canvas(256, 256), r = rng(21);
  const leaf = (cx: number, cy: number, R: number, rot: number, col: string) => {
    x.save();
    x.translate(cx, cy);
    x.rotate(rot);
    x.beginPath();
    for (let i = 0; i <= 90; i++) {
      const a = (i / 90) * Math.PI * 2;
      const lobes = 0.74 + 0.26 * Math.cos(5 * (a - 1.5 * Math.PI)); // top lobe points away from the stem
      const dd = (((a - Math.PI / 2) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI), da = Math.min(dd, 2 * Math.PI - dd);
      const sinus = 1 - 0.6 * Math.exp(-(da * da) / 0.03); // petiole notch
      const rr = R * lobes * sinus * (1 + 0.035 * Math.cos(36 * a));
      x.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    x.closePath();
    x.fillStyle = col;
    x.fill();
    const g = x.createRadialGradient(0, R * 0.2, R * 0.1, 0, 0, R);
    g.addColorStop(0, 'rgba(220,240,160,0.18)');
    g.addColorStop(1, 'rgba(10,30,5,0.25)');
    x.fillStyle = g;
    x.fill();
    x.strokeStyle = 'rgba(20,40,10,0.35)';
    x.lineWidth = 1.2;
    x.stroke();
    x.strokeStyle = 'rgba(205,225,150,0.55)';
    x.lineWidth = 1.4;
    for (const k of [0, 1, -1, 2, -2]) {
      const a = 1.5 * Math.PI + k * ((2 * Math.PI) / 5) * 0.8;
      x.beginPath();
      x.moveTo(0, R * 0.25);
      x.lineTo(Math.cos(a) * R * 0.78, Math.sin(a) * R * 0.78);
      x.stroke();
    }
    x.strokeStyle = '#6f7a2c';
    x.lineWidth = 2;
    x.beginPath();
    x.moveTo(0, R * 0.25);
    x.lineTo(0, R * 0.75);
    x.stroke();
    x.restore();
  };
  const cols = ['#4e7b2b', '#5d8b33', '#44702a', '#6b9638', '#3f6626', '#55822f', '#62903a'];
  const spots = [[70, 80, 46], [172, 70, 50], [122, 150, 54], [62, 192, 42], [196, 178, 46], [128, 54, 32], [212, 112, 30]];
  spots.forEach(([cx, cy, R], i) => leaf(cx, cy, R, r() * Math.PI * 2, cols[i]));
  return tex(c, true, false);
}

function grassTexture() {
  const { c, x } = canvas(128, 128), r = rng(8);
  for (let i = 0; i < 48; i++) {
    const b = 8 + r() * 112, hgt = 50 + r() * 74, lean = (r() - 0.5) * 40, wd = 1.6 + r() * 2.6;
    x.fillStyle = `hsl(${74 + r() * 32}, ${32 + r() * 26}%, ${24 + r() * 22}%)`;
    x.beginPath();
    x.moveTo(b - wd, 128);
    x.quadraticCurveTo(b + lean * 0.3, 128 - hgt * 0.6, b + lean, 128 - hgt);
    x.quadraticCurveTo(b + lean * 0.3 + wd * 0.5, 128 - hgt * 0.6, b + wd, 128);
    x.closePath();
    x.fill();
  }
  return tex(c, true, false);
}

function poolTexture() {
  const { c, x } = canvas(128, 128);
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  // quadratic-like falloff so the pool has no visible rim against a dark wall
  for (const [o, a] of [[0, 1], [0.2, 0.6], [0.45, 0.22], [0.7, 0.06], [1, 0]]) g.addColorStop(o, `rgba(255,255,255,${a})`);
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  return tex(c, true, false);
}

// ------------------------------------------------------------------ geometry helpers
/** turned ayvon column (base vase, fluted shaft, flared capital), 2.44 m tall from y = 0 */
function columnGeo(seg: number, flutes: boolean) {
  const P: [number, number][] = [
    [0.15, 0], [0.16, 0.03], [0.16, 0.08], [0.13, 0.1], [0.145, 0.15], [0.168, 0.24], [0.165, 0.32], [0.14, 0.4], [0.112, 0.48],
    [0.104, 0.53], [0.128, 0.56], [0.128, 0.6], [0.104, 0.63],
  ];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    P.push([0.1 - 0.012 * t + 0.004 * Math.sin(t * Math.PI), 0.66 + t * 1.36]);
  }
  P.push([0.106, 2.05], [0.106, 2.09], [0.092, 2.12], [0.1, 2.16], [0.126, 2.24], [0.152, 2.3], [0.162, 2.34], [0.142, 2.36], [0.172, 2.39], [0.172, 2.44]);
  const g = new THREE.LatheGeometry(P.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  if (flutes) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      if (y <= 0.7 || y >= 2.0) continue;
      const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 - 0.09 * (0.5 + 0.5 * Math.cos(a * 8)) ** 2;
      p.setX(i, p.getX(i) * k);
      p.setZ(i, p.getZ(i) * k);
    }
    g.computeVertexNormals();
  }
  return g;
}

/** flat rectangle on the ground with UVs in metres / tile */
function rect(x0: number, z0: number, x1: number, z1: number, y: number, tile: number) {
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / tile, -p.getZ(i) / tile);
  return g;
}
/** vertical plane facing -z (towards the courtyard), u scaled to `ru` repeats */
function facingCourt(w: number, h: number, x: number, y: number, z: number, ru = 1, flipU = false) {
  const g = new THREE.PlaneGeometry(w, h).rotateY(Math.PI).translate(x, y, z);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, (flipU ? 1 - uv.getX(i) : uv.getX(i)) * ru);
  return g;
}
function bunchGeo() {
  const r = rng(5), parts: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(0.006, 0.006, 0.08, 3)];
  for (let i = 0; i < 18; i++) {
    const f = i / 18, rad = 0.07 * (1 - f * 0.75) * (0.5 + 0.5 * r()), a = i * 2.4;
    parts.push(new THREE.SphereGeometry(0.022, 5, 4).translate(Math.cos(a) * rad, -0.04 - f * 0.2, Math.sin(a) * rad));
  }
  return merge(parts);
}

// ------------------------------------------------------------------ the courtyard set
export function buildCourtyard(L: CourtyardLayout, mats: Mats, shadows: boolean, lite: boolean): CourtyardParts {
  const root = new THREE.Group();
  root.name = 'home-courtyard-detail';
  const { w, front: fr, az, trellis: t } = L, c = w / 2;
  let triangles = 0;
  const add = <T extends THREE.Mesh>(m: T, cast = shadows) => {
    m.castShadow = cast;
    m.receiveShadow = true;
    root.add(m);
    const g = m.geometry, n = g.index ? g.index.count / 3 : g.attributes.position.count / 3;
    triangles += n * ((m as unknown as THREE.InstancedMesh).isInstancedMesh ? (m as unknown as THREE.InstancedMesh).count : 1);
    return m;
  };
  const wood = mats.wood ?? new THREE.MeshStandardMaterial({ color: '#7a5434', roughness: 0.8 });
  const metal = mats.darkmetal ?? mats.metal ?? new THREE.MeshStandardMaterial({ color: '#2a2c30', metalness: 0.6, roughness: 0.5 });
  const x0 = 0.8, x1 = w - 0.8, hw = x1 - x0;

  // ---- ayvon timber: columns, capitals, brackets, beam, roof slab, vassa poles, ledger, door frame
  const W: THREE.BufferGeometry[] = [];
  const col = columnGeo(lite ? 20 : 40, !lite);
  for (let x = 1.4; x < w - 1; x += 2.6) {
    W.push(col.clone().translate(x, 0.32, az));
    W.push(bx(0.36, 0.06, 0.36, x, 2.76, az), bx(0.62, 0.07, 0.2, x, 2.82, az), bx(0.96, 0.07, 0.22, x, 2.89, az));
  }
  W.push(bx(hw, 0.2, 0.24, c, 2.96, az));
  W.push(bx(hw + 0.3, 0.1, fr - az + 0.34, c, 3.16, (az - 0.32 + fr + 0.02) / 2));
  const cz0 = az + 0.12, cz1 = fr;
  for (let x = x0 + 0.3; x < x1 - 0.05; x += 0.3) W.push(bx(0.065, 0.065, cz1 - cz0, x, 3.093, (cz0 + cz1) / 2));
  W.push(bx(hw, 0.12, 0.1, c, 3.04, fr - 0.05));
  W.push(
    bx(0.13, 2.56, 0.2, c - 0.88, 0.32, fr - 0.08), bx(0.13, 2.56, 0.2, c + 0.88, 0.32, fr - 0.08),
    bx(1.92, 0.15, 0.22, c, 2.88, fr - 0.09), bx(1.66, 0.06, 0.16, c, 2.48, fr - 0.07), bx(1.9, 0.04, 0.34, c, 0.32, fr - 0.14),
  );
  add(new THREE.Mesh(merge(W), wood));

  // ---- painted surfaces
  const frieze = friezeTexture();
  const friezeMat = new THREE.MeshStandardMaterial({ map: frieze, roughness: 0.7 });
  add(new THREE.Mesh(merge([
    facingCourt(hw, 0.18, c, 3.06, az - 0.121, hw / 1.44),
    (() => { // back face of the beam, seen from under the ayvon
      const g = new THREE.PlaneGeometry(hw, 0.18).translate(c, 3.06, az + 0.121), uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (hw / 1.44));
      return g;
    })(),
    facingCourt(1.62, 0.34, c, 2.71, fr - 0.075, 1.62 / 1.44),
  ]), friezeMat), false);
  const ceil = new THREE.PlaneGeometry(hw, cz1 - cz0).rotateX(Math.PI / 2).translate(c, 3.159, (cz0 + cz1) / 2);
  {
    const uv = ceil.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (hw / 0.6));
  }
  add(new THREE.Mesh(ceil, new THREE.MeshStandardMaterial({ map: ceilingTexture(), roughness: 0.85 })), false);
  add(new THREE.Mesh(rect(x0 + 0.02, az - 0.88, x1 - 0.02, fr, 0.323, 1.2), new THREE.MeshStandardMaterial({ map: tileTexture(), roughness: 0.72 })), false);

  // ---- carved double door
  {
    const a = canvas(256, 704), b = canvas(256, 704);
    drawDoor(a.x, 256, 704, false);
    drawDoor(b.x, 256, 704, true);
    const map = tex(a.c, true, false), bump = tex(b.c, false, false);
    const doorMat = new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 2.2, roughness: 0.62 });
    add(new THREE.Mesh(merge([facingCourt(0.8, 2.14, c + 0.405, 1.41, fr - 0.1), facingCourt(0.8, 2.14, c - 0.405, 1.41, fr - 0.1, 1, true)]), doorMat), false);
  }

  // ---- lamps (metal + emissive glass) and light pools
  const M: THREE.BufferGeometry[] = [], G: THREE.BufferGeometry[] = [], P: THREE.BufferGeometry[] = [];
  const pend = [c - 3.6, c + 3.6];
  for (const x of pend) {
    const z = az + 0.75;
    M.push(bx(0.014, 0.34, 0.014, x, 2.82, z), new THREE.CylinderGeometry(0.035, 0.12, 0.07, 8).translate(x, 2.79, z), new THREE.CylinderGeometry(0.075, 0.06, 0.03, 8).translate(x, 2.515, z));
    G.push(new THREE.CylinderGeometry(0.1, 0.07, 0.24, 8).translate(x, 2.645, z));
    P.push(new THREE.PlaneGeometry(3, 3).rotateX(-Math.PI / 2).translate(x, 0.336, az + 0.62));
  }
  for (const x of [c - 1.3, c + 1.3]) {
    M.push(bx(0.06, 0.06, 0.16, x, 2.12, fr - 0.08), new THREE.CylinderGeometry(0.02, 0.09, 0.05, 8).translate(x, 2.425, fr - 0.17));
    G.push(new THREE.CylinderGeometry(0.07, 0.055, 0.2, 8).translate(x, 2.3, fr - 0.17));
    P.push(new THREE.PlaneGeometry(1.5, 1.5).rotateY(Math.PI).translate(x, 2.25, fr - 0.015));
  }
  for (const x of [c - L.gateW / 2 - 0.32, c + L.gateW / 2 + 0.32]) {
    const y = 3.4, z = L.wallZ;
    M.push(bx(0.24, 0.03, 0.24, x, y, z), new THREE.ConeGeometry(0.2, 0.14, 4).rotateY(Math.PI / 4).translate(x, y + 0.41, z));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) M.push(bx(0.02, 0.31, 0.02, x + sx * 0.1, y + 0.03, z + sz * 0.1));
    G.push(bx(0.18, 0.3, 0.18, x, y + 0.03, z));
  }
  P.push(new THREE.PlaneGeometry(5.2, 3.2).rotateX(-Math.PI / 2).translate(c, 0.06, az - 1.9));
  P.push(new THREE.PlaneGeometry(6.5, 2.6).rotateX(-Math.PI / 2).translate(c, 0.06, L.wallZ - 1.2));
  P.push(new THREE.PlaneGeometry(4.2, 4.2).rotateX(-Math.PI / 2).translate(c, 0.07, L.wallZ + 1.5));
  add(new THREE.Mesh(merge(M), metal));
  const glass = new THREE.MeshStandardMaterial({ color: '#f3e4c4', emissive: '#ffb45a', emissiveIntensity: 0.08, roughness: 0.3 });
  add(new THREE.Mesh(merge(G), glass), false);
  const pools = new THREE.Mesh(merge(P), new THREE.MeshBasicMaterial({
    map: poolTexture(), color: '#ffb46a', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
  }));
  pools.visible = false;
  pools.renderOrder = 2;
  root.add(pools);

  // ---- ground: herringbone brick (left sitting area + tapchan pad), lawn on the garden side, aryk
  const zA = L.wallZ + 0.24, zB = az - 0.95, drive0 = c - L.gateW / 2 - 0.3, drive1 = c + L.gateW / 2 + 0.3;
  const brickMap = canvas(512, 512), brickH = canvas(512, 512);
  drawBricks(brickMap.x, false);
  drawBricks(brickH.x, true);
  const brickMat = new THREE.MeshStandardMaterial({
    map: tex(brickMap.c), bumpMap: tex(brickH.c, false), bumpScale: 1.6, roughness: 0.9,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
  });
  const padX0 = drive1, padX1 = Math.min(w - 0.4, t.x + 1.75), padZ0 = t.z - 1.45, padZ1 = t.z + 1.45;
  add(new THREE.Mesh(merge([rect(0.6, zA, drive0, zB, 0.04, 0.8), rect(padX0, padZ0, padX1, padZ1, 0.045, 0.8)]), brickMat), false);
  const g0 = drive1, g1 = w - 0.17;
  const lawn: THREE.BufferGeometry[] = [rect(g0, zA, g1, padZ0, 0.03, 3), rect(g0, padZ1, g1, zB, 0.03, 3)];
  if (padX1 < g1 - 0.05) lawn.push(rect(padX1, padZ0, g1, padZ1, 0.03, 3));
  add(new THREE.Mesh(merge(lawn), mats.grass ?? new THREE.MeshStandardMaterial({ color: '#6f8f3a', roughness: 1 })), false);
  // brick edging between the lawn and the path to the ayvon
  add(new THREE.Mesh(merge([bx(g1 - g0, 0.07, 0.1, (g0 + g1) / 2, 0, zB), bx(0.1, 0.07, padZ0 - zA, g0, 0, (zA + padZ0) / 2), bx(0.1, 0.07, zB - padZ1, g0, 0, (padZ1 + zB) / 2)]), mats.concrete ?? brickMat), false);
  // aryk: two concrete kerbs and end caps along the left wall, a strip of water between them
  const ar0 = zA + 0.2, ar1 = zB - 0.2, am = (ar0 + ar1) / 2, alen = ar1 - ar0;
  add(new THREE.Mesh(merge([bx(0.07, 0.15, alen, 0.19, 0, am), bx(0.07, 0.15, alen, 0.53, 0, am), bx(0.41, 0.15, 0.07, 0.36, 0, ar0), bx(0.41, 0.15, 0.07, 0.36, 0, ar1)]), mats.concrete ?? metal), false);
  add(new THREE.Mesh(rect(0.225, ar0 + 0.035, 0.495, ar1 - 0.035, 0.1, 1), mats.water ?? new THREE.MeshStandardMaterial({ color: '#2d5560', roughness: 0.08, metalness: 0.4 })), false);

  // ---- grass tufts on the lawn edges and along the walls
  const tuftMat = new THREE.MeshStandardMaterial({ map: grassTexture(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.95 });
  const tuftGeo = merge([new THREE.PlaneGeometry(0.42, 0.3).translate(0, 0.15, 0), new THREE.PlaneGeometry(0.42, 0.3).rotateY(Math.PI / 2).translate(0, 0.15, 0)]);
  const r = rng(31), tufts: [number, number][] = [];
  const nT = lite ? 40 : 110;
  for (let i = 0; tufts.length < nT && i < nT * 6; i++) {
    const k = r();
    let x: number, z: number;
    if (k < 0.35) { x = g1 - 0.05 - r() * 0.3; z = zA + r() * (zB - zA); } // along the side wall
    else if (k < 0.5) { x = g0 + 0.1 + r() * (g1 - g0 - 0.2); z = zB - 0.1 - r() * 0.25; } // lawn front edge
    else if (k < 0.62) { x = 0.62 + r() * 0.25; z = zA + r() * (zB - zA); } // by the aryk
    else { x = g0 + r() * (g1 - g0); z = zA + r() * (zB - zA); }
    if (x > padX0 - 0.1 && x < padX1 + 0.1 && z > padZ0 - 0.1 && z < padZ1 + 0.1) continue;
    tufts.push([x, z]);
  }
  const tuftIM = new THREE.InstancedMesh(tuftGeo, tuftMat, tufts.length);
  {
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    tufts.forEach(([x, z], i) => {
      const sc = 0.7 + r() * 0.7;
      tuftIM.setMatrixAt(i, m4.compose(p.set(x, 0.03, z), q.setFromAxisAngle(up, r() * Math.PI), s.set(sc, sc * (0.8 + r() * 0.5), sc)));
    });
  }
  add(tuftIM, false);

  // ---- grape vine over the pergola
  const leafMat = new THREE.MeshStandardMaterial({ map: vineLeafTexture(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.78 });
  const hwp = t.tw / 2 + 0.15, cards: THREE.Matrix4[] = [], tints: THREE.Color[] = [];
  const e = new THREE.Euler(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const palette = [new THREE.Color('#ffffff'), new THREE.Color('#d9e8b0'), new THREE.Color('#f1efc0'), new THREE.Color('#c6d89a')];
  const card = (x: number, y: number, z: number, rx: number, ry: number, rz: number, sc: number) => {
    e.set(rx, ry, rz, 'YXZ');
    q.setFromEuler(e);
    cards.push(new THREE.Matrix4().compose(p.set(x, y, z), q, s.set(sc, sc, sc)));
    tints.push(palette[Math.floor(r() * palette.length)]);
  };
  const nx = 16, nz = 15; // leaf cards are 2 triangles each: Low keeps the full canopy
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    card(t.x - hwp - 0.2 + ((i + r()) * (2 * hwp + 0.4)) / nx, 2.79 + r() * 0.17, t.z - 2.45 + ((j + r()) * 4.9) / nz, -Math.PI / 2 + (r() - 0.5) * 0.9, r() * Math.PI * 2, (r() - 0.5) * 0.6, 0.5 + r() * 0.26);
  }
  const nEdge = 96;
  for (let k = 0; k < nEdge; k++) {
    const side = k % 4, f = r();
    const x = side === 2 ? t.x - hwp - 0.1 : side === 3 ? t.x + hwp + 0.1 : t.x - hwp + f * 2 * hwp;
    const z = side === 0 ? t.z - 2.4 : side === 1 ? t.z + 2.4 : t.z - 2.4 + f * 4.8;
    card(x + (r() - 0.5) * 0.2, 2.3 + r() * 0.5, z + (r() - 0.5) * 0.2, (r() - 0.5) * 0.8, r() * Math.PI * 2, (r() - 0.5) * 0.6, 0.34 + r() * 0.26);
  }
  const posts: [number, number, number, number][] = [[t.x - t.tw / 2, t.z - 2, 1, 1], [t.x + t.tw / 2, t.z + 2, -1, -1]];
  for (const [px, pz] of posts) for (let k = 0; k < 22; k++) {
    const a = r() * Math.PI * 2;
    card(px + Math.cos(a) * 0.16, 0.7 + r() * 1.95, pz + Math.sin(a) * 0.16, (r() - 0.5) * 1.2, -a + Math.PI / 2, (r() - 0.5) * 0.8, 0.28 + r() * 0.16);
  }
  const leaves = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), leafMat, cards.length);
  cards.forEach((m, i) => {
    leaves.setMatrixAt(i, m);
    leaves.setColorAt(i, tints[i]);
  });
  leaves.instanceMatrix.needsUpdate = true;
  if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
  add(leaves);
  // grape bunches hanging between the slats
  const nB = lite ? 8 : 16;
  const bunches = new THREE.InstancedMesh(bunchGeo(), new THREE.MeshStandardMaterial({ color: '#b4c35a', roughness: 0.35 }), nB);
  {
    const m4 = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < nB; i++) {
      const sc = 0.9 + r() * 0.5;
      bunches.setMatrixAt(i, m4.compose(p.set(t.x - hwp + 0.3 + r() * (2 * hwp - 0.6), 2.7, t.z - 2.1 + r() * 4.2), q.setFromAxisAngle(up, r() * 6), s.set(sc, sc, sc)));
    }
  }
  add(bunches);
  // twisted trunks climbing two posts, branches running along the slats and the beams
  const bark = new THREE.MeshStandardMaterial({ color: '#5a4330', roughness: 1 });
  const tubes: THREE.BufferGeometry[] = [];
  const segs = lite ? 24 : 48;
  for (const [px, pz, dx, dz] of posts) {
    const up: THREE.Vector3[] = [];
    for (let i = 0; i <= 14; i++) {
      const f = i / 14, a = f * Math.PI * 3 + px;
      up.push(new THREE.Vector3(px + Math.cos(a) * 0.1, 0.02 + f * 2.72, pz + Math.sin(a) * 0.1));
    }
    tubes.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(up), segs, 0.042, 5));
    for (const along of ['z', 'x'] as const) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 8; i++) {
        const f = i / 8, wv = Math.sin(f * 9 + px) * 0.08;
        pts.push(along === 'z'
          ? new THREE.Vector3(px + dx * (0.1 + f * 0.6) + wv, 2.74 + Math.sin(f * 5) * 0.04, pz + dz * f * 3.4)
          : new THREE.Vector3(px + dx * f * (t.tw - 0.4), 2.74 + Math.cos(f * 6) * 0.04, pz + dz * (0.1 + f * 0.5) + wv));
      }
      tubes.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), Math.round(segs * 0.6), 0.024, 4));
    }
  }
  add(new THREE.Mesh(merge(tubes), bark));

  return { root, leafMat, tuftMat, leaves, bunches, glass, pools, triangles };
}
