import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { AssetManager } from '@/game/engine/AssetManager';
import type { CollisionWorld } from '@/game/physics/collision';
import { frameToWorld, groundAt } from './guzor/network';
import { HOME_LOT_INFO, HOME_HOUSE_DEPTH, HOUSE_GATE_W, HOUSE_WALL_Z, houseYard, homeTrellis } from './cityLayout';
import { buildCourtyard, type CourtyardParts } from './homeDetail';

/** one prop placement in the home lot frame (x along the street, z into the lot) */
interface Place { id: string; x: number; z: number; yaw?: number; y?: number; r?: number; s?: [number, number, number] }

/**
 * Benchmark neighbourhood dressing for Joshqin's home:
 *  - a hand-modelled tapchan (wooden platform with railings, kurpacha cushions, low table) under a timber pergola,
 *  - photo-scanned CC0 props (Poly Haven) in the courtyard and on the street, drawn with instancing (one draw call per prop mesh).
 * The prop files live in public/assets/props (multi-file build); without them only the hand-modelled parts appear.
 */
export class HomeProps {
  readonly group = new THREE.Group();
  loaded = 0;
  /** true once every prop file has been placed (or the prop set is unavailable) */
  ready = false;
  private center: { x: number; z: number };
  /** lot-space root: children use local lot coordinates */
  private lot = new THREE.Group();

  /** Milestone D courtyard detail: ayvon, carved door, vine, paving, aryk, lamps (world/homeDetail.ts) */
  readonly courtyard: CourtyardParts;
  private season = '';
  private lampK = -1;

  constructor(private assets: AssetManager, private col: CollisionWorld, private shadows: boolean, mats: Record<string, THREE.Material>, private lite = false) {
    const L = HOME_LOT_INFO;
    this.center = frameToWorld(L.ox, L.oz, L.rot, L.w / 2, L.d / 2);
    this.lot.position.set(L.ox, groundAt(this.center.x, this.center.z), L.oz);
    this.lot.rotation.y = L.rot;
    this.group.add(this.lot);
    this.buildTapchan(mats.wood, mats.darkmetal ?? mats.metal);
    const y = houseYard(L.d - 0.3, HOME_HOUSE_DEPTH);
    this.courtyard = buildCourtyard({ w: L.w, front: y.front, az: y.az, wallZ: HOUSE_WALL_Z, gateW: HOUSE_GATE_W, trellis: homeTrellis() }, mats, shadows, lite);
    this.lot.add(this.courtyard.root);
  }

  // ------------------------------------------------------------ tapchan + pergola (procedural, always present)
  private buildTapchan(wood: THREE.Material, metal: THREE.Material) {
    const t = homeTrellis();
    const W = Math.min(2.6, t.tw - 0.4), D = 2.0, H = 0.5;
    const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
    const woodParts: THREE.BufferGeometry[] = [];
    // legs, frame, deck boards
    for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) woodParts.push(box(0.09, H, 0.09, sx * (W / 2 - 0.06), H / 2, sz * (D / 2 - 0.06)));
    woodParts.push(box(W, 0.1, 0.05, 0, H - 0.09, D / 2 - 0.03), box(W, 0.1, 0.05, 0, H - 0.09, -D / 2 + 0.03), box(0.05, 0.1, D, W / 2 - 0.03, H - 0.09, 0), box(0.05, 0.1, D, -W / 2 + 0.03, H - 0.09, 0));
    for (let i = 0; i < 9; i++) woodParts.push(box(W, 0.035, D / 9 - 0.012, 0, H - 0.018, -D / 2 + (i + 0.5) * (D / 9)));
    // railing on the back and both ends: corner posts, top rail, turned balusters
    const rh = 0.46;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) woodParts.push(box(0.07, rh + 0.04, 0.07, sx * (W / 2 - 0.04), H + rh / 2, sz * (D / 2 - 0.04)));
    woodParts.push(box(W, 0.05, 0.07, 0, H + rh, D / 2 - 0.04), box(0.07, 0.05, D, W / 2 - 0.04, H + rh, 0), box(0.07, 0.05, D, -W / 2 + 0.04, H + rh, 0));
    for (let x = -W / 2 + 0.2; x < W / 2 - 0.1; x += 0.17) woodParts.push(new THREE.CylinderGeometry(0.018, 0.022, rh - 0.04, 6).translate(x, H + rh / 2 - 0.02, D / 2 - 0.04));
    for (const sx of [-1, 1]) for (let z = -D / 2 + 0.22; z < D / 2 - 0.12; z += 0.17) woodParts.push(new THREE.CylinderGeometry(0.018, 0.022, rh - 0.04, 6).translate(sx * (W / 2 - 0.04), H + rh / 2 - 0.02, z));
    // low table (xontaxta)
    woodParts.push(box(0.95, 0.04, 0.6, 0, H + 0.3, -0.1));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) woodParts.push(box(0.05, 0.28, 0.05, sx * 0.42, H + 0.14, -0.1 + sz * 0.25));
    // pergola: timber beams and slats over the steel posts built by houseLot()
    const ph = 2.62, hw = t.tw / 2 + 0.15;
    for (const sz of [-2, 2]) woodParts.push(box(t.tw + 0.5, 0.12, 0.08, 0, ph, sz));
    for (let x = -hw; x <= hw + 0.01; x += (2 * hw) / 7) woodParts.push(box(0.06, 0.09, 4.7, x, ph + 0.1, 0));
    const woodMesh = new THREE.Mesh(mergeGeometries(woodParts.map((g) => g.toNonIndexed()))!, wood);
    // kurpacha cushions with an ikat-like striped cloth, bolsters, and the dasturxon on the table
    const cloth = new THREE.MeshStandardMaterial({ map: stripedCloth(), roughness: 0.95 });
    const clothParts = [
      box(W - 0.24, 0.07, 0.5, 0, H + 0.035, D / 2 - 0.36), box(0.5, 0.07, D - 0.9, W / 2 - 0.36, H + 0.035, -0.18), box(0.5, 0.07, D - 0.9, -W / 2 + 0.36, H + 0.035, -0.18),
      new THREE.CylinderGeometry(0.11, 0.11, 0.55, 10).rotateZ(Math.PI / 2).translate(W / 2 - 0.5, H + 0.18, D / 2 - 0.2),
      new THREE.CylinderGeometry(0.11, 0.11, 0.55, 10).rotateZ(Math.PI / 2).translate(-W / 2 + 0.5, H + 0.18, D / 2 - 0.2),
    ];
    const clothMesh = new THREE.Mesh(mergeGeometries(clothParts.map((g) => g.toNonIndexed()))!, cloth);
    const dastur = new THREE.Mesh(box(0.8, 0.012, 0.46, 0, H + 0.327, -0.1), new THREE.MeshStandardMaterial({ color: '#f1ece0', roughness: 0.9 }));
    // carport gutter + downpipe detail on the steel posts side (dark metal), a wall lamp by the gate
    const y = houseYard(HOME_LOT_INFO.d - 0.3, HOME_HOUSE_DEPTH), c = HOME_LOT_INFO.w / 2;
    const metalParts = [box(0.07, 0.07, y.padZ1 - 5.1, c + 2.25 - t.x, 2.6, (5.3 + y.padZ1) / 2 - t.z), box(0.05, 2.5, 0.05, c + 2.25 - t.x, 1.3, y.padZ1 + 0.1 - t.z)];
    const metalMesh = new THREE.Mesh(mergeGeometries(metalParts.map((g) => g.toNonIndexed()))!, metal);
    const set = new THREE.Group();
    set.position.set(t.x, 0, t.z);
    for (const m of [woodMesh, clothMesh, dastur, metalMesh]) {
      m.castShadow = this.shadows;
      m.receiveShadow = true;
      set.add(m);
    }
    this.lot.add(set);
  }

  private layout(): Place[] {
    const { w, d } = HOME_LOT_INFO;
    const c = w / 2, y = houseYard(d - 0.3, HOME_HOUSE_DEPTH), az = y.az, deck = 0.32, t = homeTrellis();
    const lm = (0.8 + c - 2.6) / 2; // middle of the sitting area left of the drive
    const P: Place[] = [
      // sitting area and wall-side pots
      { id: 'outdoor_table_chair_set_01', x: lm, z: 8.9, yaw: 0.3, r: 1.1 },
      { id: 'plastic_monobloc_chair_01', x: lm + 1.7, z: 11.0, yaw: 2.5 }, { id: 'plastic_monobloc_chair_01', x: lm - 1.2, z: 6.6, yaw: -0.5 },
      { id: 'potted_plant_01', x: 0.95, z: 6.1 }, { id: 'potted_plant_02', x: 0.95, z: 7.9, yaw: 1.2 }, { id: 'potted_plant_04', x: 0.95, z: 9.7, yaw: 2.1 }, { id: 'potted_plant_02', x: 0.95, z: 11.5, yaw: 0.4 },
      { id: 'watering_can_metal_01', x: 1.5, z: 12.6, yaw: 0.8 }, { id: 'wooden_bucket_01', x: 2.1, z: 13.0 }, { id: 'garden_hose_wall_mounted_01', x: 0.3, z: 13.6, yaw: Math.PI / 2, y: 0.9 },
      { id: 'plastic_broom', x: c - 2.75, z: 5.25, yaw: 0.4 }, { id: 'barrel_03', x: c + 2.95, z: 5.55, r: 0.45 },
      { id: 'old_tyre', x: c - 2.7, z: y.padZ1 - 0.5, yaw: 0.3 }, { id: 'old_tyre', x: c - 2.75, z: y.padZ1 - 0.45, yaw: 1.1, y: 0.22 },
      { id: 'wooden_ladder', x: w - 0.75, z: az - 1.7, yaw: 0.1 },
      // garden between the tapchan and the ayvon
      { id: 'tree_small_02', x: c + 3.4, z: az - 1.6, yaw: 0.7, r: 0.35 }, { id: 'shrub_01', x: w - 1.4, z: az - 1.9 }, { id: 'shrub_04', x: w - 1.2, z: 5.6, yaw: 2 },
      { id: 'flower_gazania', x: t.x - 1.7, z: t.z - 2.3 }, { id: 'flower_gazania', x: t.x - 0.6, z: t.z - 2.4, yaw: 1.3 }, { id: 'flower_gazania', x: t.x + 0.6, z: t.z - 2.35, yaw: 2.2 },
      // tea on the tapchan table
      { id: 'brass_pot_01', x: t.x + 0.15, z: t.z - 0.1, y: 0.84, s: [0.55, 0.55, 0.55] },
      // ayvon
      { id: 'planter_box_01', x: c - 1.9, z: az - 1.3 }, { id: 'planter_box_01', x: c + 1.9, z: az - 1.3 }, { id: 'brass_pot_01', x: c + 3.6, z: az + 0.3, y: deck },
      { id: 'potted_plant_04', x: c - 3.6, z: az + 0.2, yaw: 1, y: deck }, { id: 'plastic_monobloc_chair_01', x: c - 2.4, z: az + 0.5, yaw: 3.0, y: deck },
      // street in front of the house: bench and bin on the sidewalk, greenery on the roadside strip
      { id: 'metal_trash_can', x: c + 3.7, z: 4.0, r: 0.35 }, { id: 'painted_wooden_bench', x: c - 5.4, z: 4.1, yaw: Math.PI, r: 0.6 },
      { id: 'potted_plant_01', x: c - 2.75, z: 4.15 }, { id: 'potted_plant_02', x: c + 2.75, z: 4.15, yaw: 1 },
      { id: 'shrub_03', x: 2.4, z: 2.2, yaw: 0.5 }, { id: 'shrub_04', x: w - 2.4, z: 2.2, yaw: 1.7 }, { id: 'shrub_01', x: c + 6.0, z: 2.1, yaw: 2.6 },
      { id: 'tree_small_02', x: -1.2, z: 2.3, yaw: 2.0, r: 0.35 }, { id: 'tree_small_02', x: w + 1.4, z: 2.3, yaw: 4.1, r: 0.35 },
    ];
    // Low presets: fewer of the heaviest plants (each tree is ~14k triangles, each shrub ~3.5k)
    if (this.lite) return P.filter((p, i) => !/^shrub_/.test(p.id) && (p.id !== 'tree_small_02' || P.findIndex((q) => q.id === 'tree_small_02') === i));
    return P;
  }

  async load() {
    try {
      return await this.loadProps();
    } finally {
      this.ready = true;
    }
  }

  private async loadProps() {
    const base = `${import.meta.env.BASE_URL}assets/props/`;
    let ids: string[] = [];
    try {
      if (!/^https?:$/.test(location.protocol)) return 0;
      const r = await fetch(`${base}props.json`, { cache: 'no-cache' });
      if (!r.ok) return 0;
      ids = Object.keys(((await r.json()) as { props?: Record<string, unknown> }).props ?? {});
    } catch {
      return 0;
    }
    const L = HOME_LOT_INFO;
    const plan = this.layout().filter((p) => ids.includes(p.id));
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), pos = new THREE.Vector3(), scl = new THREE.Vector3();
    for (const id of new Set(plan.map((p) => p.id))) {
      const g = await this.assets.loadGLTF(`prop.${id}`, `${base}${id}.glb`);
      if (!g) continue;
      const places = plan.filter((p) => p.id === id);
      g.scene.updateMatrixWorld(true);
      // one InstancedMesh per mesh of the prop: N placements cost one draw call instead of N
      g.scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
          const sm = mat as THREE.MeshStandardMaterial;
          if (sm.transparent || sm.alphaTest > 0) { sm.transparent = false; sm.alphaTest = 0.4; sm.side = THREE.DoubleSide; }
          if (sm.map) sm.map.anisotropy = 4;
        }
        const im = new THREE.InstancedMesh(m.geometry, m.material, places.length);
        places.forEach((p, i) => {
          pos.set(p.x, p.y ?? 0, p.z);
          q.setFromAxisAngle(up, p.yaw ?? 0);
          scl.set(...(p.s ?? [1, 1, 1]));
          im.setMatrixAt(i, m4.compose(pos, q, scl).multiply(m.matrixWorld));
        });
        im.instanceMatrix.needsUpdate = true;
        im.computeBoundingSphere();
        im.castShadow = this.shadows;
        im.receiveShadow = true;
        this.lot.add(im);
      });
      for (const p of places) {
        if (p.r) { const w = frameToWorld(L.ox, L.oz, L.rot, p.x, p.z); this.col.addCentered(w.x, w.z, p.r * 2, p.r * 2, 2); }
        this.loaded++;
      }
    }
    return this.loaded;
  }

  /** hide the whole set when Joshqin is far from home; lamps follow the night factor (0 day … 1 night) */
  update(px: number, pz: number, night = 0) {
    this.group.visible = (px - this.center.x) ** 2 + (pz - this.center.z) ** 2 < 220 * 220;
    const k = Math.round(THREE.MathUtils.smoothstep(night, 0.12, 0.45) * 50) / 50; // lights go on at dusk
    if (k === this.lampK) return;
    this.lampK = k;
    const cy = this.courtyard;
    cy.glass.emissiveIntensity = 0.08 + k * 4;
    (cy.pools.material as THREE.MeshBasicMaterial).opacity = k * 0.9;
    cy.pools.visible = k > 0.01;
  }

  /** vine through the year: bare in winter, fresh in spring, grapes in summer and autumn */
  setSeason(key: string) {
    if (key === this.season) return;
    this.season = key;
    const cy = this.courtyard;
    cy.leaves.visible = key !== 'qish';
    cy.bunches.visible = key === 'yoz' || key === 'kuz';
    cy.leafMat.color.set(key === 'kuz' ? '#ffbe78' : key === 'bahor' ? '#dcf5b4' : '#ffffff');
    cy.tuftMat.color.set(key === 'qish' ? '#c8b088' : key === 'kuz' ? '#e8d090' : '#ffffff');
  }
}

/** striped kurpacha cloth (procedural canvas texture, original pattern) */
function stripedCloth() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const x = c.getContext('2d')!;
  const cols = ['#a3232b', '#f0e6d2', '#1f4f8a', '#e0a526', '#a3232b', '#2e7d4f', '#f0e6d2', '#7a1c22'];
  let px = 0;
  for (let i = 0; px < 256; i++) { const w = 6 + ((i * 7) % 5) * 6; x.fillStyle = cols[i % cols.length]; x.fillRect(px, 0, w, 64); px += w; }
  // soft ikat-like feathering between stripes
  x.globalAlpha = 0.18;
  for (let i = 0; i < 260; i++) { x.fillStyle = i % 2 ? '#ffffff' : '#000000'; x.fillRect((i * 37) % 256, (i * 13) % 64, 1, 5); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 1);
  return t;
}
