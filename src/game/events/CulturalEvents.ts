import * as THREE from 'three';
import { clone as skClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { ActiveMission, MissionStep, Vec2 } from '@/types';
import { useGame } from '@/stores/gameStore';
import { NET, frameToWorld, groundAt } from '@/game/world/guzor/network';
import { POIS, HOME_GATE } from '@/game/world/cityLayout';
import { pushMessage } from '@/systems/phone/phone';
import { earn } from '@/systems/economy/economy';
import { seasonOf } from '@/systems/world/seasons';
import { formatSom } from '@/utils/math';

type EventId = 'navruz' | 'hashar' | 'toy' | 'bozor' | 'futbol';
interface EventDef { id: EventId; name: string; invite: string; hours: [number, number]; crowd: number; anims: string[]; place: () => Vec2; due: (day: number) => boolean; task: (c: Vec2) => { title: string; reward: number; steps: MissionStep[] } }

const siteCenter = (kinds: string[]): Vec2 | null => {
  const L = NET.lots.find((l) => l.site && kinds.includes(l.site.kind as string));
  return L ? frameToWorld(L.ox, L.oz, L.rot, L.w / 2, Math.min(L.d / 2, 22)) : null;
};
const poi = (k: string) => POIS.find((p) => p.kind === k)?.pos ?? { x: 0, z: 0 };
const off = (p: Vec2, dx: number, dz: number) => ({ x: p.x + dx, z: p.z + dz });

/** Uzbek community events with real decorations, gathered NPCs and a related task */
const EVENTS: EventDef[] = [
  {
    id: 'navruz', name: 'Navro‘z sayli', invite: 'Navro‘z muborak! Saylgohda sumalak va sayl. Kazon uchun o‘tin va un kerak — yordam bering!', hours: [9, 21], crowd: 14, anims: ['talk', 'wave', 'idle_look', 'wait'],
    place: () => siteCenter(['park']) ?? off(poi('bazaar'), 14, 10), due: (d) => seasonOf(d) === 'bahor' && (d - 1) % 24 === 1,
    task: (c) => ({ title: 'Navro‘z: sumalak uchun un va o‘tin', reward: 150_000, steps: [
      { label: 'Bozordan un va o‘tin oling', pos: poi('bazaar'), radius: 6, kind: 'pickup', hold: 2.5, giveItem: 'tadbir' },
      { label: 'Saylgohga yetkazing', pos: c, radius: 8, kind: 'dropoff', hold: 2 },
      { label: 'Kazon yoniga joylashtiring (piyoda)', pos: off(c, 3, 0), radius: 3, kind: 'work', hold: 4, requireOnFoot: true, takeItem: 'tadbir', npc: true },
    ] }),
  },
  {
    id: 'hashar', name: 'Mahalla hashari', invite: 'Bugun mahalla hashari! Ko‘chani tozalaymiz, ariq bo‘yiga ko‘chat ekamiz. Supurgi va ko‘chatlarni olib kelsangiz savob bo‘ladi.', hours: [8, 13], crowd: 10, anims: ['work', 'bag', 'talk', 'idle_look'],
    place: () => off(HOME_GATE, 22, -2), due: (d) => d % 6 === 5,
    task: (c) => ({ title: 'Hashar: ko‘chat va supurgilar', reward: 80_000, steps: [
      { label: 'Bozordan ko‘chat va supurgilarni oling', pos: poi('bazaar'), radius: 6, kind: 'pickup', hold: 2.5, giveItem: 'tadbir' },
      { label: 'Mahallaga olib keling', pos: c, radius: 9, kind: 'dropoff', hold: 1.5 },
      { label: 'Ko‘chatlarni eking (piyoda)', pos: off(c, -4, 2), radius: 3, kind: 'work', hold: 5, requireOnFoot: true, takeItem: 'tadbir', npc: true },
    ] }),
  },
  {
    id: 'futbol', name: 'Futbol: mahalliy o‘yin', invite: 'Bugun stadionda mahalliy o‘yin! Muxlislar uchun suv va bayroqlarni yetkazish kerak.', hours: [15, 20], crowd: 16, anims: ['wave', 'talk', 'wait', 'idle_look'],
    place: () => siteCenter(['stadium']) ?? off(poi('jobs'), 16, 12), due: (d) => d % 5 === 4,
    task: (c) => ({ title: 'Futbol: muxlislarga suv va bayroqlar', reward: 120_000, steps: [
      { label: 'Ombordan suv va bayroqlarni oling', pos: poi('warehouse'), radius: 7, kind: 'pickup', hold: 2.5, giveItem: 'tadbir' },
      { label: 'Stadionga yetkazing', pos: c, radius: 10, kind: 'dropoff', hold: 2, takeItem: 'tadbir', npc: true },
    ] }),
  },
  {
    id: 'toy', name: 'To‘y tayyorgarligi', invite: 'Qo‘shnimizning to‘yi! To‘yxonaga stol-stul va dasturxon kerak — yordam bering.', hours: [10, 22], crowd: 12, anims: ['talk', 'wave', 'wait2', 'phone'],
    place: () => siteCenter(['toyxona', 'wedding', 'hall', 'restaurant']) ?? off(poi('osh'), 12, 10), due: (d) => d % 4 === 1,
    task: (c) => ({ title: 'To‘y: stol-stul va dasturxon', reward: 200_000, steps: [
      { label: 'Ombordan stol-stullarni oling', pos: poi('warehouse'), radius: 7, kind: 'pickup', hold: 3, giveItem: 'tadbir' },
      { label: 'To‘yxonaga olib boring', pos: c, radius: 9, kind: 'dropoff', hold: 2 },
      { label: 'Dasturxonni yozing (piyoda)', pos: off(c, 2, 2), radius: 3, kind: 'work', hold: 5, requireOnFoot: true, takeItem: 'tadbir', npc: true },
    ] }),
  },
  {
    id: 'bozor', name: 'Bozor kuni', invite: 'Bugun katta bozor kuni: sotuvchilar ko‘p. Do‘konga yuk yetkazuvchi kerak!', hours: [6, 17], crowd: 16, anims: ['bag', 'talk', 'trolley', 'idle_look'],
    place: () => off(poi('bazaar'), 0, 0), due: (d) => d % 3 === 0,
    task: (c) => ({ title: 'Bozor kuni: do‘konga yuk', reward: 90_000, steps: [
      { label: 'Ombordan mahsulotni oling', pos: poi('warehouse'), radius: 7, kind: 'pickup', hold: 2.5, giveItem: 'tadbir' },
      { label: 'Bozordagi do‘konga topshiring', pos: off(c, 4, -3), radius: 4, kind: 'dropoff', hold: 2, takeItem: 'tadbir', npc: true },
    ] }),
  },
];

interface CrowdMember { root: THREE.Object3D; mixer: THREE.AnimationMixer }

/** event manager: schedule, decorations, gathered NPCs, a related task, rewards and reputation */
export class CulturalEvents {
  readonly group = new THREE.Group();
  active: EventDef | null = null;
  private center: Vec2 = { x: 0, z: 0 };
  private crowd: CrowdMember[] = [];
  private manual: { id: EventId; day: number } | null = null;
  private done = new Set<string>();
  rep = 0;
  private mats = {
    pole: new THREE.MeshStandardMaterial({ color: '#d8d2c4', roughness: 0.6 }),
    flags: ['#2c7cc4', '#f2f0ea', '#2e9a4a', '#c8352b'].map((c) => new THREE.MeshStandardMaterial({ color: c, side: THREE.DoubleSide, roughness: 0.8 })),
    wood: new THREE.MeshStandardMaterial({ color: '#7a5434', roughness: 0.8 }),
    cloth: new THREE.MeshStandardMaterial({ color: '#b3262f', roughness: 0.9 }),
    white: new THREE.MeshStandardMaterial({ color: '#f4f1ea', roughness: 0.8 }),
    kazan: new THREE.MeshStandardMaterial({ color: '#2a2622', metalness: 0.6, roughness: 0.5 }),
    bulb: new THREE.MeshStandardMaterial({ color: '#ffe6a8', emissive: '#ffcf6a', emissiveIntensity: 1.6 }),
    green: new THREE.MeshStandardMaterial({ color: '#4f7d33', roughness: 1 }),
  };

  constructor(scene: THREE.Scene, private npcSource: () => { scene: THREE.Object3D; clips: Record<string, THREE.AnimationClip> } | null) {
    scene.add(this.group);
  }

  list() {
    return EVENTS.map((e) => ({ id: e.id, name: e.name, active: this.active?.id === e.id }));
  }

  /** developer start for testing (lasts for the rest of the in-game day) */
  start(id: string) {
    if (this.active) this.end();
    this.manual = { id: id as EventId, day: useGame.getState().day };
  }

  stop() {
    this.manual = null;
    if (this.active) this.end();
  }

  save() {
    return { done: [...this.done].slice(-60), rep: this.rep, manual: this.manual };
  }

  load(d: unknown) {
    this.end(true);
    const o = (d ?? {}) as { done?: string[]; rep?: number; manual?: { id: EventId; day: number } | null };
    this.done = new Set(Array.isArray(o.done) ? o.done : []);
    this.rep = typeof o.rep === 'number' ? o.rep : 0;
    this.manual = o.manual && EVENTS.some((e) => e.id === o.manual!.id) ? o.manual : null;
  }

  /** which event (if any) is running now */
  private scheduled(day: number, minutes: number): EventDef | null {
    const h = (minutes / 60) % 24;
    if (this.manual && this.manual.day === day) return EVENTS.find((e) => e.id === this.manual!.id) ?? null;
    for (const e of EVENTS) if (e.due(day) && h >= e.hours[0] && h < e.hours[1] && !this.done.has(`${day}:${e.id}:over`)) return e;
    return null;
  }

  get place(): Vec2 | null {
    return this.active ? this.center : null;
  }

  update(dt: number, day: number, minutes: number, player: Vec2) {
    const want = this.scheduled(day, minutes);
    if (want?.id !== this.active?.id) {
      if (this.active) this.end();
      if (want) this.begin(want);
    }
    if (!this.active) return;
    const near = Math.hypot(player.x - this.center.x, player.z - this.center.z) < 160;
    this.group.visible = near;
    if (near) for (const c of this.crowd) c.mixer.update(dt);
  }

  private begin(e: EventDef) {
    this.active = e;
    this.center = e.place();
    this.buildDecor(e);
    this.buildCrowd(e);
    pushMessage('Mahalla raisi', `${e.name}: ${e.invite} (joyga borib E bosing)`, 'event');
  }

  private end(silent = false) {
    const e = this.active;
    for (const c of this.crowd) c.mixer.stopAllAction();
    this.crowd = [];
    for (const o of [...this.group.children]) {
      this.group.remove(o);
      const m = o as THREE.Mesh;
      if (m.isMesh && m.geometry) m.geometry.dispose();
    }
    this.active = null;
    if (e && !silent) {
      this.done.add(`${useGame.getState().day}:${e.id}:over`);
      if (this.manual?.id === e.id) this.manual = null;
      pushMessage('Mahalla raisi', `${e.name} yakunlandi. Qatnashganingiz uchun rahmat!`, 'event', false);
    }
  }

  /** start the event's task as the active mission */
  startTask() {
    const e = this.active;
    const s = useGame.getState();
    if (!e) return false;
    if (s.mission) { s.notify('Avval joriy ishni yakunlang', 'bad'); return false; }
    if (this.done.has(`${s.day}:${e.id}:task`)) { s.notify('Bu tadbir vazifasi bajarilgan', 'info'); return false; }
    const t = e.task(this.center);
    const mission: ActiveMission = { jobId: `event-${e.id}`, title: t.title, steps: t.steps, stepIndex: 0, reward: t.reward, startedAt: performance.now(), progress: 0 };
    useGame.setState({ mission, panel: null });
    s.notify(`Tadbir vazifasi: ${t.title} · ${formatSom(t.reward)}`, 'info');
    return true;
  }

  /** called when any job finishes (MISSION_HOOKS) */
  onJobDone(jobId: string) {
    if (!jobId.startsWith('event-')) return;
    const s = useGame.getState();
    this.done.add(`${s.day}:${jobId.slice(6)}:task`);
    this.rep += 10;
    earn(50_000, 'Mahalla minnatdorchiligi');
    pushMessage('Mahalla raisi', `Katta rahmat, Joshqin! Mahalladagi obro‘ingiz: ${this.rep}. Sovg‘a: 50 000 so‘m.`, 'event');
  }

  /** "E" near the event centre */
  interaction(p: Vec2): { label: string; run: () => void } | null {
    const s = useGame.getState();
    if (!this.active || s.mission) return null;
    if (Math.hypot(p.x - this.center.x, p.z - this.center.z) > 9) return null;
    if (this.done.has(`${s.day}:${this.active.id}:task`)) return null;
    return { label: `${this.active.name}: yordam berish`, run: () => this.startTask() };
  }

  // ------------------------------------------------------------ decorations (built procedurally, removed on end)
  private buildDecor(e: EventDef) {
    const c = this.center, gy = groundAt(c.x, c.z), M = this.mats;
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, ry = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(c.x + x, gy + y, c.z + z);
      m.rotation.y = ry;
      m.castShadow = true;
      m.receiveShadow = true;
      this.group.add(m);
      return m;
    };
    // bunting ring: poles with strings of flags (all events)
    const R = e.id === 'hashar' ? 7 : 11, poles = 8;
    const flagGeo = () => { const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.18, 0, 0), new THREE.Vector3(0.18, 0, 0), new THREE.Vector3(0, -0.42, 0)]); g.computeVertexNormals(); return g; };
    for (let i = 0; i < poles; i++) {
      const a = (i / poles) * Math.PI * 2, b = ((i + 1) / poles) * Math.PI * 2;
      const x0 = Math.cos(a) * R, z0 = Math.sin(a) * R, x1 = Math.cos(b) * R, z1 = Math.sin(b) * R;
      add(new THREE.CylinderGeometry(0.05, 0.07, 4.2, 6), M.pole, x0, 2.1, z0);
      for (let k = 1; k < 9; k++) {
        const t = k / 9, sag = Math.sin(t * Math.PI) * 0.5;
        add(flagGeo(), M.flags[k % 4], x0 + (x1 - x0) * t, 4.1 - sag, z0 + (z1 - z0) * t, Math.atan2(x1 - x0, z1 - z0) + Math.PI / 2);
      }
    }
    if (e.id === 'navruz' || e.id === 'toy') {
      // dasturxon tables, kazan on a hearth / string lights and guest chairs
      for (let k = -1; k <= 1; k++) {
        add(new THREE.BoxGeometry(5, 0.08, 1.1), M.cloth, k * 2.2 - 1, 0.76, k * 3.2);
        for (const sx of [-2.3, 2.3]) for (const sz of [-0.45, 0.45]) add(new THREE.BoxGeometry(0.06, 0.74, 0.06), M.wood, k * 2.2 - 1 + sx, 0.37, k * 3.2 + sz);
      }
      if (e.id === 'navruz') {
        add(new THREE.CylinderGeometry(0.8, 0.9, 0.5, 14), M.wood, 5, 0.25, -3);
        add(new THREE.SphereGeometry(0.85, 16, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), M.kazan, 5, 1.35, -3);
      } else {
        for (let i = 0; i < 24; i++) add(new THREE.SphereGeometry(0.08, 8, 6), M.bulb, Math.cos((i / 24) * Math.PI * 2) * (R - 0.4), 3.9 - Math.abs(Math.sin(i)) * 0.3, Math.sin((i / 24) * Math.PI * 2) * (R - 0.4));
        for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) add(new THREE.BoxGeometry(0.45, 0.9, 0.45), M.white, -5 + i * 1.1, 0.45, 6 + r * 1.2);
      }
    } else if (e.id === 'bozor') {
      for (let i = 0; i < 6; i++) {
        const x = -10 + i * 4;
        add(new THREE.BoxGeometry(2.6, 0.9, 1.2), M.wood, x, 0.45, -6);
        add(new THREE.BoxGeometry(3, 0.06, 2), M.flags[i % 4], x, 2.4, -6.2);
        for (const sx of [-1.4, 1.4]) add(new THREE.CylinderGeometry(0.04, 0.04, 2.4, 6), M.pole, x + sx, 1.2, -5.4);
        add(new THREE.SphereGeometry(0.35, 10, 8), M.green, x - 0.6, 1.05, -6);
      }
    } else if (e.id === 'hashar') {
      for (let i = 0; i < 5; i++) add(new THREE.BoxGeometry(0.6, 0.45, 0.4), M.white, -3 + i * 0.7, 0.22, 3);
      for (let i = 0; i < 8; i++) {
        add(new THREE.CylinderGeometry(0.03, 0.04, 1.4, 6), M.wood, -6 + i * 1.6, 0.7, -3);
        add(new THREE.SphereGeometry(0.35, 8, 6), M.green, -6 + i * 1.6, 1.5, -3);
      }
    } else if (e.id === 'futbol') {
      add(new THREE.BoxGeometry(8, 1.6, 0.08), M.flags[0], 0, 3.2, -R + 0.5);
      for (const sx of [-4, 4]) add(new THREE.CylinderGeometry(0.06, 0.06, 4, 6), M.pole, sx, 2, -R + 0.5);
    }
  }

  private buildCrowd(e: EventDef) {
    for (let i = 0; i < e.crowd; i++) {
      const src = this.npcSource();
      if (!src) break;
      const root = skClone(src.scene);
      const a = (i / e.crowd) * Math.PI * 2 + (i % 3) * 0.3, r = 3.5 + (i % 4) * 1.6;
      const x = this.center.x + Math.cos(a) * r, z = this.center.z + Math.sin(a) * r;
      root.position.set(x, groundAt(x, z), z);
      root.rotation.y = Math.atan2(this.center.x - x, this.center.z - z) + (i % 2 ? 0.5 : -0.4);
      root.traverse((o) => ((o as THREE.Mesh).castShadow = true));
      const mixer = new THREE.AnimationMixer(root);
      const clip = src.clips[e.anims[i % e.anims.length]] ?? src.clips.idle;
      if (clip) { const act = mixer.clipAction(clip).play(); act.time = Math.random() * clip.duration; }
      this.group.add(root);
      this.crowd.push({ root, mixer });
    }
  }

  get crowdCount() {
    return this.crowd.length;
  }
}
