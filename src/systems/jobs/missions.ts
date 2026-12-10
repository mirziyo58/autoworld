import { pushMessage, logMission } from '@/systems/phone/phone';
import type { ActiveMission, MissionStep, Vec2 } from '@/types';
import { useGame } from '@/stores/gameStore';
import { ECONOMY, MONTHLY_CAREERS } from '@/config/economy';
import { VEHICLE_MAP } from '@/config/vehicles';
import { SITES, poiOf, randomCurbPoint, type SpecialKind } from '@/game/world/cityLayout';
import { eventMods } from '@/systems/events/worldEvents';
import { STATION, frameToWorld } from '@/game/world/guzor/network';
import { earn } from '@/systems/economy/economy';
import { formatSom, pick, rand } from '@/utils/math';

export interface JobDef {
  id: string;
  name: string;
  description: string;
  pay: string;
  requireVehicle: boolean;
  glyph: string;
}

export const JOBS: JobDef[] = [
  { id: 'taxi', name: 'Taksi haydovchisi', description: 'Yo‘lovchini oling va manziliga eltib qo‘ying. Qimmatroq mashina — qimmatroq yo‘l haqi.', pay: 'Masofaga qarab', requireVehicle: true, glyph: 'T' },
  { id: 'delivery', name: 'Ovqat yetkazish', description: 'Osh markazidan issiq oshni olib, mijozga sovutmasdan yetkazing.', pay: 'Masofa + choychaqa', requireVehicle: false, glyph: 'O' },
  { id: 'velokuryer', name: 'Velo-kuryer (tezkor)', description: 'Velosiped yoki piyoda shahar bo‘ylab 3 ta shoshilinch buyurtmani yetkazing.', pay: '65 000 – 115 000 so‘m', requireVehicle: false, glyph: 'V' },
  { id: 'skuterkuryer', name: 'Skuter tezkor yetkazish', description: 'Bozor va Osh markazidan 4 ta buyurtmani skuterda tez tarqating.', pay: '110 000 – 160 000 so‘m', requireVehicle: false, glyph: 'S' },
  { id: 'courier', name: 'Kuryer', description: 'Pochta omboridan uchta posilka olib, shahar bo‘ylab tarqating.', pay: 'Har posilka uchun', requireVehicle: false, glyph: 'P' },
  { id: 'vokzalyuk', name: 'Vokzal pochtasi (poyezd yuki)', description: 'G‘uzor vokzaliga kelgan poyezd yuklarini pochta ombori va bozorga yetkazing.', pay: '140 000+ so‘m', requireVehicle: false, glyph: 'R' },
  { id: 'avtobus', name: 'Shahar marshrutkasi', description: 'Vokzal, bozor, bank va stadion bo‘ylab yo‘lovchilarni tashiydigan yo‘nalish.', pay: '185 000 so‘m', requireVehicle: true, glyph: 'A' },
  { id: 'mechanic', name: 'Mexanik', description: 'Avtoservisdan asboblarni olib, yo‘lda qolgan mashinani tuzating.', pay: 'Har buyurtma uchun', requireVehicle: false, glyph: 'M' },
  { id: 'farmer', name: 'Fermer', description: 'Fermer xo‘jaligida hosil yig‘ib, dehqon bozoriga topshiring.', pay: 'Hosil uchun', requireVehicle: false, glyph: 'F' },
  { id: 'cargo', name: 'Yuk tashish', description: 'Pochta omboridan katta yukni qishloq yoki sanoat zonasiga yetkazing. Karvon bilan +40%.', pay: 'Masofaga qarab', requireVehicle: true, glyph: 'Y' },
  { id: 'qurilish', name: 'Qurilish ta’minoti', description: 'Ombordan qurilish materiallarini Yangi Hayot majmuasi va maktabga olib boring.', pay: '195 000 so‘m', requireVehicle: true, glyph: 'Q' },
  { id: 'inkassator', name: 'Bank inkassatsiyasi', description: 'Bozor va AYOQSH tushumlarini xavfsiz tarzda Bankka olib keling.', pay: '260 000 so‘m', requireVehicle: true, glyph: 'I' },
  { id: 'workshop', name: 'Ustaxona xodimi', description: 'Avtoservisda smena: uchta mashinani ko‘rikdan o‘tkazing.', pay: 'Smena uchun', requireVehicle: false, glyph: 'U' },
  { id: 'shop', name: 'Do‘kon sotuvchisi', description: 'Bozordagi do‘konda smena: mijozlar buyurtmasini qabul qiling, omborxonadan mahsulotni topib, qo‘liga bering.', pay: 'Smena uchun + choychaqa', requireVehicle: false, glyph: 'D' },
  { id: 'patrul', name: 'Tungi mahalla patruli', description: 'Mahalla, vokzal va shahar markazi nuqtalarida xavfsizlik nazoratini bajaring.', pay: '125 000 so‘m', requireVehicle: false, glyph: 'N' },
  { id: 'dorixona', name: 'Dorixona kuryeri', description: 'Markazdan zarur dorilarni qishloq va mahallalarga shoshilinch yetkazing.', pay: '95 000+ so‘m', requireVehicle: false, glyph: 'K' },
  { id: 'bogbon', name: 'Bog‘bon va obodonlashtirish', description: 'Humo bog‘i va Sho‘rtan stadioni ko‘kalamzorlarini parvarishlang.', pay: '110 000 so‘m', requireVehicle: false, glyph: 'G' },
  { id: 'event', name: 'Tadbir tashkilotchisi', description: 'To‘y yoki mahalla tadbiri: egasi bilan gaplashing, ombordan stol-stullarni olib, joyga yetkazing va joylashtiring.', pay: 'Tadbir uchun', requireVehicle: true, glyph: 'E' },
  { id: 'business', name: 'Biznes egasi', description: 'Tijorat binosini sotib oling — u har kuni bank hisobingizga daromad keltiradi.', pay: 'Har kuni', requireVehicle: false, glyph: 'B' },
];

const NAMES = ['Dilnoza opa', 'Sherzod aka', 'Malika', 'Jasur', 'Gulnora xola', 'Bobur', 'Nodira', 'Rustam aka', 'Shahnoza', 'Otabek', 'Feruza', 'Sanjar'];
const len = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z);

function jasurMeetPoint(jobId: string): { address: string; pos: Vec2 } {
  const safePoi = (kind: SpecialKind) => {
    try { return poiOf(kind).pos; } catch { return { x: STATION.x, z: STATION.z + 18 }; }
  };
  const points: Record<string, { address: string; pos: Vec2 }> = {
    taxi: { address: 'Temir yo‘l ko‘chasi, 1 (Vokzal maydoni)', pos: { x: STATION.x + 2, z: STATION.z + 18 } },
    avtobus: { address: 'Temir yo‘l ko‘chasi, 1 (Vokzal maydoni)', pos: { x: STATION.x + 2, z: STATION.z + 18 } },
    vokzalyuk: { address: 'Temir yo‘l ko‘chasi, 1 (Vokzal yuk bekati)', pos: { x: STATION.x - 3, z: STATION.z + 18 } },
    delivery: { address: 'Osh markazi ko‘chasi, 5', pos: { x: safePoi('osh').x + 2, z: safePoi('osh').z + 2 } },
    skuterkuryer: { address: 'Osh markazi ko‘chasi, 5', pos: { x: safePoi('osh').x + 2, z: safePoi('osh').z + 2 } },
    bogbon: { address: 'Humo bog‘i xiyoboni, 9', pos: { x: safePoi('bazaar').x + 4, z: safePoi('bazaar').z - 6 } },
    velokuryer: { address: 'Dehqon bozori ko‘chasi, 3', pos: { x: safePoi('bazaar').x + 2, z: safePoi('bazaar').z + 2 } },
    shop: { address: 'Dehqon bozori ko‘chasi, 3 (Savdo rastasi)', pos: { x: safePoi('bazaar').x + 2, z: safePoi('bazaar').z + 2 } },
    courier: { address: 'Pochta ombori yo‘li, 7', pos: { x: safePoi('warehouse').x + 2, z: safePoi('warehouse').z + 2 } },
    cargo: { address: 'Pochta ombori yo‘li, 7', pos: { x: safePoi('warehouse').x + 2, z: safePoi('warehouse').z + 2 } },
    qurilish: { address: 'Pochta ombori yo‘li, 7', pos: { x: safePoi('warehouse').x + 2, z: safePoi('warehouse').z + 2 } },
    mechanic: { address: 'Sanoat ko‘chasi, 12 (Avtoservis)', pos: { x: safePoi('service').x + 2, z: safePoi('service').z + 2 } },
    workshop: { address: 'Sanoat ko‘chasi, 12 (Avtoservis)', pos: { x: safePoi('service').x + 2, z: safePoi('service').z + 2 } },
    farmer: { address: 'Oltin dala ko‘chasi, 2 (Fermer xo‘jaligi)', pos: { x: safePoi('farm').x + 2, z: safePoi('farm').z + 2 } },
    inkassator: { address: 'Mustaqillik ko‘chasi, 8 (Bank yoni)', pos: { x: safePoi('bank').x + 2, z: safePoi('bank').z + 2 } },
    dorixona: { address: 'Mustaqillik ko‘chasi, 8 (Markaziy dorixona)', pos: { x: safePoi('bank').x + 2, z: safePoi('bank').z + 2 } },
    patrul: { address: 'Markaziy ko‘cha, 14 (Mehnat birjasi)', pos: { x: safePoi('jobs').x + 2, z: safePoi('jobs').z + 2 } },
    event: { address: 'Markaziy ko‘cha, 14 (Mehnat birjasi)', pos: { x: safePoi('jobs').x + 2, z: safePoi('jobs').z + 2 } },
  };
  if (points[jobId]) return points[jobId];
  const jPos = safePoi('jobs');
  return { address: 'Markaziy ko‘cha, 14 (Mehnat birjasi)', pos: { x: jPos.x + 2, z: jPos.z + 2 } };
}

export function hireMonthlyCareer(careerId: string) {
  const c = MONTHLY_CAREERS.find((x) => x.id === careerId);
  if (!c) return;
  const s = useGame.getState();
  if (s.mission) {
    s.notify('Avval joriy topshiriqni yakunlang yoki bekor qiling', 'bad');
    return;
  }
  const jPos = poiOf('jobs').pos;
  const meetMap: Record<string, { address: string; pos: Vec2 }> = {
    'vokzal-navbatchi': { address: 'Temir yo‘l ko‘chasi, 1 (G‘uzor vokzali)', pos: { x: STATION.x + 2, z: STATION.z + 18 } },
    'shahar-kuryer': { address: 'Pochta ombori yo‘li, 7', pos: { x: poiOf('warehouse').pos.x + 2, z: poiOf('warehouse').pos.z + 2 } },
    'avtoservis-usta': { address: 'Sanoat ko‘chasi, 12 (Avtoservis)', pos: { x: poiOf('service').pos.x + 2, z: poiOf('service').pos.z + 2 } },
    'inkassator-oylik': { address: 'Mustaqillik ko‘chasi, 8 (G‘uzor Banki)', pos: { x: poiOf('bank').pos.x + 2, z: poiOf('bank').pos.z + 2 } },
    'hokimiyat-mutaxassis': { address: 'Markaziy ko‘cha, 14 (Mehnat birjasi)', pos: { x: jPos.x + 2, z: jPos.z + 2 } },
  };
  const meet = meetMap[c.id] ?? { address: 'Markaziy ko‘cha, 14 (Mehnat birjasi)', pos: { x: jPos.x + 2, z: jPos.z + 2 } };
  const briefText = `Men — Jasur aka. «${c.title}» (${formatSom(c.monthlySalary)} / oy) ishiga kirish uchun intizom shart: smenani vaqtida topshirasiz va berilgan barcha topshiriqlarni so‘zsiz bajarasiz. Aks holda ishdan haydalib, qamoqxonaga jo‘natilasiz. Rozimisiz?`;
  const step: MissionStep = {
    label: `Jasur aka oldiga boring — ${meet.address}`,
    pos: meet.pos,
    radius: 5,
    kind: 'work',
    hold: 0.7,
    npc: true,
    jasurBrief: true,
    address: meet.address,
    briefText,
  };
  const mission: ActiveMission = {
    jobId: `career:${c.id}`,
    title: `Ishga kirish: ${c.title}`,
    steps: [step],
    stepIndex: 0,
    reward: c.monthlySalary,
    startedAt: performance.now(),
    progress: 0,
  };
  useGame.setState({ mission, panel: null });
  s.notify(`Manzil: ${meet.address} — Jasur aka sizni kutmoqda`, 'info');
  pushMessage('Jasur aka', `Manzilga keling: ${meet.address}. «${c.title}» bo‘yicha shartlarni tushuntiraman.`, 'job', false);
}

export function quitMonthlyCareer() {
  useGame.setState({ salaryJobId: null, salaryDays: 0 });
  useGame.getState().notify('Oylik ishdan bo‘shadingiz', 'info');
}

export function doMonthlyShift() {
  const s = useGame.getState();
  const c = MONTHLY_CAREERS.find((x) => x.id === s.salaryJobId);
  if (!c) return;
  if (s.lastSalaryShiftDay === s.day) {
    s.notify('Bugungi smena allaqachon tasdiqlangan. Ertaga yana qaytishingiz mumkin.', 'info');
    return;
  }
  const nextDays = s.salaryDays + 1;
  earn(c.shiftPay, `Smena: ${c.title}`);
  if (nextDays >= c.cycleDays) {
    earn(c.monthlySalary, `Oylik maosh: ${c.title}`);
    useGame.setState({ salaryDays: 0, lastSalaryShiftDay: s.day });
    s.notify(`Oylik maosh olindi: +${formatSom(c.monthlySalary)} (+${formatSom(c.shiftPay)} smena)!`, 'good');
    pushMessage('Buxgalteriya', `Oylik maoshingiz tushdi: ${formatSom(c.monthlySalary)} (${c.title}).`, 'bank', false);
  } else {
    useGame.setState({ salaryDays: nextDays, lastSalaryShiftDay: s.day });
    s.notify(`Smena yakunlandi (+${formatSom(c.shiftPay)}). Oylikkacha ${c.cycleDays - nextDays} kun qoldi.`, 'good');
  }
}

export function tickMonthlyCareerDay() {
  const s = useGame.getState();
  const c = MONTHLY_CAREERS.find((x) => x.id === s.salaryJobId);
  if (!c) return;
  const nextDays = s.salaryDays + 1;
  if (nextDays >= c.cycleDays) {
    earn(c.monthlySalary, `Oylik maosh: ${c.title}`);
    useGame.setState({ salaryDays: 0 });
    s.notify(`Oylik maosh tushdi: +${formatSom(c.monthlySalary)} (${c.title})`, 'good');
    pushMessage('Buxgalteriya', `Har oylik maosh hisobingizga o‘tkazildi: ${formatSom(c.monthlySalary)}.`, 'bank', false);
  } else {
    useGame.setState({ salaryDays: nextDays });
  }
}

function fieldPoints(count: number): Vec2[] {
  const farmLot = SITES.find((L) => L.site?.kind === 'farm');
  const rng = Math.random;
  if (farmLot) {
    return Array.from({ length: count }, () =>
      frameToWorld(farmLot.ox, farmLot.oz, farmLot.rot, rand(rng, 10, Math.max(14, farmLot.w - 10)), rand(rng, 14, Math.max(18, farmLot.d - 10)))
    );
  }
  const f = poiOf('farm').pos;
  return Array.from({ length: count }, (_, idx) => ({ x: f.x + 8 + idx * 5, z: f.z + 10 }));
}

export function startJob(jobId: string, ctx: { pos: Vec2; inVehicle: boolean; vehicleSpecId: string | null }): boolean {
  const s = useGame.getState();
  const job = JOBS.find((j) => j.id === jobId);
  if (!job || jobId === 'business') return false;
  if (s.mission) {
    s.notify('Avval joriy ishni yakunlang yoki bekor qiling', 'bad');
    return false;
  }
  if (job.requireVehicle && !ctx.vehicleSpecId) {
    s.notify('Bu ish uchun transport kerak', 'bad');
    return false;
  }
  const rng = Math.random;
  const J = ECONOMY.jobs;
  let steps: MissionStep[] = [];
  let reward = 0;
  let title = job.name;

  if (jobId === 'taxi') {
    const name = pick(rng, NAMES);
    const a = randomCurbPoint(rng, undefined, ctx.pos, 120);
    const b = randomCurbPoint(rng, undefined, a, 320);
    const factor = VEHICLE_MAP[ctx.vehicleSpecId ?? 'lola']?.fareFactor ?? 1;
    reward = Math.round(((J.taxiBase + J.taxiPerMeter * len(a, b)) * factor * eventMods.fare) / 1000) * 1000;
    title = `Taksi: ${name}`;
    steps = [
      { label: `${name}ni olib keting`, pos: a, radius: 6, kind: 'pickup', hold: 2, requireVehicle: true, giveItem: 'yolovchi' },
      { label: `${name}ni manziliga eltib qo‘ying`, pos: b, radius: 6, kind: 'dropoff', hold: 1.5, requireVehicle: true, takeItem: 'yolovchi' },
    ];
  } else if (jobId === 'delivery') {
    const shop = poiOf('osh').pos;
    const b = randomCurbPoint(rng, ['mahalla', 'apartments', 'downtown'], shop, 250);
    reward = Math.round((J.deliveryBase + J.deliveryPerMeter * len(shop, b)) / 1000) * 1000;
    title = `Yetkazish: ${pick(rng, NAMES)}ga osh`;
    steps = [
      { label: 'Osh markazidan buyurtmani oling', pos: shop, radius: 5, kind: 'pickup', hold: 2, giveItem: 'osh' },
      { label: 'Oshni mijozga yetkazing', pos: b, radius: 6, kind: 'dropoff', hold: 1.5, takeItem: 'osh' },
    ];
  } else if (jobId === 'velokuryer') {
    const baz = poiOf('bazaar').pos;
    const d1 = randomCurbPoint(rng, ['mahalla', 'downtown'], baz, 180);
    const d2 = randomCurbPoint(rng, ['mahalla', 'downtown'], d1, 180);
    const d3 = randomCurbPoint(rng, ['mahalla', 'apartments'], d2, 180);
    reward = 65_000 + Math.round((len(baz, d1) + len(d1, d2) + len(d2, d3)) * 35 / 1000) * 1000;
    title = 'Velo-kuryer: tezkor buyurtma';
    steps = [
      { label: 'Bozordan buyurtmalarni oling', pos: baz, radius: 6, kind: 'pickup', hold: 2, giveItem: 'posilka' },
      ...[d1, d2, d3].map((p, idx) => ({ label: `${idx + 1}-mijozga topshiring`, pos: p, radius: 6, kind: 'dropoff' as const, hold: 1.2, takeItem: 'posilka' })),
    ];
  } else if (jobId === 'skuterkuryer') {
    const osh = poiOf('osh').pos;
    const drops = [
      randomCurbPoint(rng, ['downtown', 'mahalla'], osh, 210),
      randomCurbPoint(rng, ['apartments', 'downtown'], osh, 240),
      randomCurbPoint(rng, ['mahalla', 'apartments'], osh, 260),
    ];
    reward = 110_000 + Math.round((len(osh, drops[0]) + len(drops[0], drops[1]) + len(drops[1], drops[2])) * 30 / 1000) * 1000;
    title = 'Skuter tezkor yetkazish';
    steps = [
      { label: 'Osh markazidan 3 ta buyurtmani oling', pos: osh, radius: 6, kind: 'pickup', hold: 2, giveItem: 'posilka' },
      ...drops.map((p, idx) => ({ label: `${idx + 1}-manzilga yetkazing`, pos: p, radius: 6, kind: 'dropoff' as const, hold: 1.2, takeItem: 'posilka' })),
    ];
  } else if (jobId === 'vokzalyuk') {
    const stPos = STATION;
    const wh = poiOf('warehouse').pos;
    const baz = poiOf('bazaar').pos;
    reward = 145_000;
    title = 'Vokzal pochtasi';
    steps = [
      { label: 'G‘uzor vokzalidan poyezd yukini oling', pos: { x: stPos.x, z: stPos.z + 18 }, radius: 9, kind: 'pickup', hold: 2.5, giveItem: 'yuk' },
      { label: 'Bir qismini Pochta omboriga tushiring', pos: wh, radius: 7, kind: 'dropoff', hold: 2 },
      { label: 'Qolgan qismini Dehqon bozoriga yetkazing', pos: baz, radius: 7, kind: 'dropoff', hold: 2, takeItem: 'yuk' },
    ];
  } else if (jobId === 'avtobus') {
    const stPos = { x: STATION.x, z: STATION.z + 18 };
    const baz = poiOf('bazaar').pos;
    const bank = poiOf('bank').pos;
    const osh = poiOf('osh').pos;
    reward = 185_000;
    title = 'Shahar marshrutkasi';
    steps = [
      { label: 'Vokzal bekatidan yo‘lovchilarni oling', pos: stPos, radius: 9, kind: 'pickup', hold: 2.5, requireVehicle: true, giveItem: 'yolovchi' },
      { label: 'Bank bekati (yo‘lovchi almashinuvi)', pos: bank, radius: 8, kind: 'work', hold: 2.5, requireVehicle: true },
      { label: 'Osh markazi bekati', pos: osh, radius: 8, kind: 'work', hold: 2.5, requireVehicle: true },
      { label: 'Bozor oxirgi bekatiga yetib keling', pos: baz, radius: 8, kind: 'dropoff', hold: 2.5, requireVehicle: true, takeItem: 'yolovchi' },
    ];
  } else if (jobId === 'qurilish') {
    const wh = poiOf('warehouse').pos;
    const dst = randomCurbPoint(rng, ['apartments', 'downtown'], wh, 300);
    reward = 195_000;
    title = 'Qurilish ta’minoti';
    steps = [
      { label: 'Ombordan qurilish yukini orting', pos: wh, radius: 7, kind: 'pickup', hold: 3, requireVehicle: true, giveItem: 'yuk' },
      { label: 'Qurilish maydoniga yetkazing', pos: dst, radius: 7, kind: 'dropoff', hold: 3, requireVehicle: true, takeItem: 'yuk' },
    ];
  } else if (jobId === 'inkassator') {
    const baz = poiOf('bazaar').pos;
    const fuel = poiOf('fuel').pos;
    const bank = poiOf('bank').pos;
    reward = 260_000;
    title = 'Bank inkassatsiyasi';
    steps = [
      { label: 'Bozordan kunlik tushumni oling', pos: baz, radius: 7, kind: 'pickup', hold: 2.5, requireVehicle: true, giveItem: 'yuk' },
      { label: 'AYOQSH tushumini qo‘shib oling', pos: fuel, radius: 8, kind: 'pickup', hold: 2.5, requireVehicle: true },
      { label: 'Bankka xavfsiz topshiring', pos: bank, radius: 7, kind: 'dropoff', hold: 2.5, requireVehicle: true, takeItem: 'yuk' },
    ];
  } else if (jobId === 'patrul') {
    const p1 = randomCurbPoint(rng, ['mahalla'], ctx.pos, 180);
    const p2 = { x: STATION.x, z: STATION.z + 18 };
    const p3 = poiOf('bazaar').pos;
    reward = 125_000;
    title = 'Mahalla patruli';
    steps = [
      { label: 'Mahalla ko‘chasini ko‘zdan kechiring', pos: p1, radius: 8, kind: 'work', hold: 3 },
      { label: 'Vokzal hududini tekshiring', pos: p2, radius: 9, kind: 'work', hold: 3 },
      { label: 'Bozor atrofidagi tartibni tasdiqlang', pos: p3, radius: 8, kind: 'work', hold: 3 },
    ];
  } else if (jobId === 'dorixona') {
    const start = poiOf('bank').pos;
    const dst = randomCurbPoint(rng, ['village', 'mahalla'], start, 280);
    reward = Math.round((45_000 + len(start, dst) * 40) / 1000) * 1000;
    title = 'Dorixona kuryeri';
    steps = [
      { label: 'Markazdan dori qutisini oling', pos: start, radius: 6, kind: 'pickup', hold: 2, giveItem: 'posilka' },
      { label: 'Bemor manziliga yetkazing', pos: dst, radius: 6, kind: 'dropoff', hold: 2, takeItem: 'posilka' },
    ];
  } else if (jobId === 'bogbon') {
    const park = poiOf('bazaar').pos;
    const p1 = { x: park.x + 12, z: park.z - 16 };
    const p2 = { x: park.x - 14, z: park.z - 14 };
    const p3 = poiOf('osh').pos;
    reward = 110_000;
    title = 'Bog‘bonlik smenasi';
    steps = [
      { label: 'Ko‘chatlar va suvni tayyorlang', pos: p1, radius: 4, kind: 'work', hold: 3, requireOnFoot: true },
      { label: 'Daraxt va gullarni sug‘oring', pos: p2, radius: 4, kind: 'work', hold: 4, requireOnFoot: true },
      { label: 'Hisobotni topshiring', pos: p3, radius: 6, kind: 'dropoff', hold: 2 },
    ];
  } else if (jobId === 'courier') {
    const wh = poiOf('warehouse').pos;
    const drops = [randomCurbPoint(rng, undefined, wh, 200)];
    drops.push(randomCurbPoint(rng, undefined, drops[0], 200));
    drops.push(randomCurbPoint(rng, undefined, drops[1], 200));
    reward = J.courierPerDrop * 3 + Math.round((len(wh, drops[0]) + len(drops[0], drops[1]) + len(drops[1], drops[2])) * 25 / 1000) * 1000;
    title = 'Kuryer: 3 ta posilka';
    steps = [
      { label: 'Ombordan posilkalarni oling', pos: wh, radius: 5, kind: 'pickup', hold: 2.5, giveItem: 'posilka' },
      ...drops.map((p, n) => ({ label: `${n + 1}-posilkani topshiring`, pos: p, radius: 6, kind: 'dropoff' as const, hold: 1.2, takeItem: 'posilka' })),
    ];
  } else if (jobId === 'mechanic') {
    const shop = poiOf('service').pos;
    const p = randomCurbPoint(rng, undefined, shop, 220);
    reward = J.mechanicFix;
    title = 'Mexanik: yo‘lda qolgan mashina';
    steps = [
      { label: 'Avtoservisdan asboblarni oling', pos: shop, radius: 7, kind: 'pickup', hold: 2, giveItem: 'asboblar' },
      { label: 'Mashinani tuzating (piyoda turing)', pos: p, radius: 4, kind: 'work', hold: 6, requireOnFoot: true, takeItem: 'asboblar', prop: 'brokenCar' },
    ];
  } else if (jobId === 'cargo') {
    const wh = poiOf('warehouse').pos;
    const b = randomCurbPoint(rng, ['village', 'industrial'], wh, 350);
    const factor = ctx.vehicleSpecId === 'karvon' ? 1.4 : 1;
    reward = Math.round(((J.cargoPerMeter * len(wh, b)) * factor) / 1000) * 1000 + 60_000;
    title = 'Yuk tashish: ombor → mijoz';
    steps = [
      { label: 'Ombordan yukni oling', pos: wh, radius: 7, kind: 'pickup', hold: 3, requireVehicle: true, giveItem: 'yuk' },
      { label: 'Yukni manzilga yetkazing', pos: b, radius: 7, kind: 'dropoff', hold: 3, requireVehicle: true, takeItem: 'yuk' },
    ];
  } else if (jobId === 'workshop') {
    const shop = poiOf('service').pos;
    reward = J.workshopShift;
    title = 'Ustaxona: smena';
    steps = [
      { label: 'Avtoservisga keling', pos: shop, radius: 7, kind: 'pickup', hold: 1.5 },
      ...[-6, 0, 6].map((dx, n) => ({ label: `${n + 1}-mashinani ko‘rikdan o‘tkazing`, pos: { x: shop.x + dx, z: shop.z - 12 }, radius: 3, kind: 'work' as const, hold: 4, requireOnFoot: true })),
    ];
  } else if (jobId === 'farmer') {
    const farm = poiOf('farm').pos;
    const bazaar = poiOf('bazaar').pos;
    reward = J.farmerHarvest;
    title = 'Fermer: hosil yig‘ish';
    steps = [
      { label: 'Fermer xo‘jaligiga boring', pos: farm, radius: 5, kind: 'pickup', hold: 1.5 },
      ...fieldPoints(4).map((p, n) => ({ label: `Hosil yig‘ing (${n + 1}/4)`, pos: p, radius: 3, kind: 'work' as const, hold: 2.5, requireOnFoot: true, giveItem: 'hosil' })),
      { label: 'Hosilni dehqon bozoriga topshiring', pos: bazaar, radius: 6, kind: 'dropoff', hold: 2, takeItem: 'hosil' },
    ];
  } else if (jobId === 'shop') {
    const shop = poiOf('bazaar').pos;
    const names = [pick(rng, NAMES), pick(rng, NAMES)];
    const goods = [pick(rng, ['5 kg guruch', 'bir quti choy', '2 litr yog‘', 'non va qatiq']), pick(rng, ['sabzi va piyoz', 'shakar 3 kg', 'mayiz', 'tuxum (30 ta)'])];
    const ang = rng() * Math.PI * 2;
    const at = (k: number, r: number) => ({ x: shop.x + Math.cos(ang + k) * r, z: shop.z + Math.sin(ang + k) * r });
    reward = J.workshopShift + 40_000;
    title = 'Do‘kon: savdo smenasi';
    steps = [
      { label: 'Bozordagi do‘konga keling', pos: shop, radius: 6, kind: 'pickup', hold: 1.5 },
      ...names.flatMap((n, k) => [
        { label: `${n}dan buyurtmani oling (${goods[k]})`, pos: at(k * 1.4, 7), radius: 2.5, kind: 'work' as const, hold: 2.5, requireOnFoot: true, npc: true },
        { label: `Omborxonadan topib keling: ${goods[k]}`, pos: at(k * 1.4 + 2.6, 11), radius: 2.5, kind: 'work' as const, hold: 3, requireOnFoot: true, giveItem: 'mahsulot' },
        { label: `${n}ga mahsulotni bering va hisob-kitob qiling`, pos: at(k * 1.4, 7), radius: 2.5, kind: 'dropoff' as const, hold: 2, requireOnFoot: true, takeItem: 'mahsulot', npc: true },
      ]),
    ];
  } else if (jobId === 'event') {
    const venue = randomCurbPoint(rng, ['mahalla', 'downtown'], ctx.pos, 260);
    const wh = poiOf('warehouse').pos;
    const host = pick(rng, NAMES);
    reward = Math.round((180_000 + 60 * len(wh, venue)) / 1000) * 1000;
    title = `Tadbir: ${host}ning to‘yiga tayyorgarlik`;
    steps = [
      { label: `${host} bilan gaplashing (tadbir joyi)`, pos: venue, radius: 3, kind: 'work', hold: 2.5, requireOnFoot: true, npc: true },
      { label: 'Ombordan stol va stullarni oling', pos: wh, radius: 7, kind: 'pickup', hold: 3, requireVehicle: true, giveItem: 'stullar' },
      { label: 'Stol-stullarni tadbir joyiga olib boring', pos: venue, radius: 7, kind: 'dropoff', hold: 2, requireVehicle: true },
      { label: 'Stol-stullarni joylashtiring (piyoda)', pos: venue, radius: 4, kind: 'work', hold: 5, requireOnFoot: true, takeItem: 'stullar' },
      { label: `${host}ga tayyorligini ayting`, pos: venue, radius: 3, kind: 'work', hold: 1.5, requireOnFoot: true, npc: true },
    ];
  }
  if (!steps.length) return false;
  const meet = jasurMeetPoint(jobId);
  const summary = steps.map((st, i) => `${i + 1}) ${st.label}`).join('; ');
  const jasurStep: MissionStep = {
    label: `Jasur aka oldiga boring — ${meet.address}`,
    pos: meet.pos,
    radius: 5,
    kind: 'work',
    hold: 0.8,
    npc: true,
    jasurBrief: true,
    address: meet.address,
    briefText: `Assalomu alaykum! Manzilga yetib keldingiz (${meet.address}). Bugungi «${title}» ishi bo‘yicha nima qilishingiz kerak: ${summary}. Mukofot: ${formatSom(reward)}. Agar aytganimni bajarmasangiz, ishdan bo‘shatilasiz va qamoqxonaga jo‘natilasiz! Boshlaysizmi?`,
  };
  steps = [jasurStep, ...steps];
  const mission: ActiveMission = { jobId, title, steps, stepIndex: 0, reward, startedAt: performance.now(), progress: 0 };
  useGame.setState({ mission, panel: null });
  s.notify(`Manzil: ${meet.address} — Jasur aka kutmoqda`, 'info');
  pushMessage('Jasur aka', `«${title}» uchun manzilga keling: ${meet.address}. Nima qilishni tushuntiraman.`, 'job', false);
  return true;
}

export function finishJasurBriefing(accepted: boolean) {
  const s = useGame.getState();
  const m = s.mission;
  if (!m) return;
  if (accepted) {
    if (m.jobId.startsWith('career:')) {
      const careerId = m.jobId.slice(7);
      const c = MONTHLY_CAREERS.find((x) => x.id === careerId);
      useGame.setState({ mission: null, ...(c ? { salaryJobId: c.id, salaryDays: 0 } : {}) });
      if (c) {
        s.notify(`Jasur aka tasdig‘i bilan ishga kirdingiz: ${c.title}`, 'good');
        pushMessage('Jasur aka', `Zo‘r! Endi «${c.title}» (${formatSom(c.monthlySalary)} / oy) lavozimidasiz. Smenalarni o‘z vaqtida bajaring.`, 'job', false);
      }
      return;
    }
    const next = m.steps[1];
    if (next) {
      s.notify(`Jasur aka topshirig‘i: ${next.label}`, 'good');
      useGame.setState({ mission: { ...m, stepIndex: 1, progress: 0 } });
    } else {
      useGame.setState({ mission: null });
    }
  } else {
    const keep = s.cargo.filter((c) => !['yolovchi', 'osh', 'posilka', 'asboblar', 'hosil', 'yuk', 'mahsulot', 'stullar', 'tadbir'].includes(c.id));
    useGame.setState({ mission: null, salaryJobId: null, salaryDays: 0, cargo: keep });
    s.notify('Jasur aka aytganiga kirmadingiz — ishdan bo‘shatildingiz!', 'bad');
    MISSION_HOOKS.onDisobey?.('Jasur aka aytgan topshiriqni rad etganingiz uchun ishdan bo‘shatildingiz va qamoqxonaga olindingiz.');
  }
}

export function cancelMission() {
  const s = useGame.getState();
  if (!s.mission) return;
  const abandonedAfterBrief = !!s.mission.steps[0]?.jasurBrief && s.mission.stepIndex >= 1;
  const keep = s.cargo.filter((c) => !['yolovchi', 'osh', 'posilka', 'asboblar', 'hosil', 'yuk', 'mahsulot', 'stullar', 'tadbir'].includes(c.id));
  if (abandonedAfterBrief) {
    useGame.setState({ mission: null, salaryJobId: null, salaryDays: 0, cargo: keep });
    s.notify('Jasur aka topshirig‘ini tashlab ketdingiz — ishdan bo‘shatildingiz!', 'bad');
    MISSION_HOOKS.onDisobey?.('Jasur aka bergan ishni bajarmasdan tashlab ketganingiz uchun ishdan haydalib qamoqxonaga tushdingiz.');
    return;
  }
  useGame.setState({ mission: null, cargo: keep });
  s.notify('Ish bekor qilindi', 'bad');
}

const ITEM_NAMES: Record<string, string> = {
  yolovchi: 'Yo‘lovchi',
  osh: 'Issiq osh',
  posilka: 'Posilka',
  asboblar: 'Mexanik asboblari',
  hosil: 'Hosil qopi',
  yuk: 'Katta yuk',
  mahsulot: 'Mahsulot',
  stullar: 'Stol-stullar',
  tadbir: 'Tadbir buyumlari',
};

function addItem(id: string, qty: number) {
  const cargo = [...useGame.getState().cargo];
  const it = cargo.find((c) => c.id === id);
  if (it) it.qty += qty;
  else cargo.push({ id, name: ITEM_NAMES[id] ?? id, qty });
  useGame.setState({ cargo });
}

function takeItem(id: string, all: boolean) {
  const cargo = useGame
    .getState()
    .cargo.map((c) => (c.id === id ? { ...c, qty: all ? 0 : c.qty - 1 } : c))
    .filter((c) => c.qty > 0);
  useGame.setState({ cargo });
}

export interface MissionTick {
  distance: number;
  target: Vec2;
  holdRatio: number;
  blocked: string | null;
}

/** advance the active mission; returns HUD info */
export function updateMission(dt: number, ctx: { pos: Vec2; inVehicle: boolean; speedKmh: number }): MissionTick | null {
  const s = useGame.getState();
  const m = s.mission;
  if (!m) return null;
  const step = m.steps[m.stepIndex];
  const distance = len(ctx.pos, step.pos);
  let blocked: string | null = null;
  if (distance <= step.radius) {
    if (step.requireVehicle && !ctx.inVehicle) blocked = 'Transportda bo‘lishingiz kerak';
    else if (step.requireOnFoot && ctx.inVehicle) blocked = 'Transportdan tushing';
    else if (ctx.inVehicle && ctx.speedKmh > 6) blocked = 'To‘xtang';
  }
  const inside = distance <= step.radius && !blocked;
  let progress = inside ? m.progress + dt : Math.max(0, m.progress - dt * 2);

  if (progress >= step.hold) {
    if (step.jasurBrief) {
      if (!s.dialogue) MISSION_HOOKS.onJasurArrive?.(m);
      return { distance, target: step.pos, holdRatio: 1, blocked: 'Jasur aka bilan gaplashing' };
    }
    if (step.giveItem) addItem(step.giveItem, step.giveItem === 'posilka' ? 3 : 1);
    if (step.takeItem) takeItem(step.takeItem, step.takeItem === 'hosil');
    const next = m.stepIndex + 1;
    if (next >= m.steps.length) {
      const minutes = (performance.now() - m.startedAt) / 60000;
      const quick = minutes < 2 + m.steps.length * 0.8;
      const bonus = quick ? Math.round((m.reward * ECONOMY.jobs.speedBonus) / 1000) * 1000 : 0;
      earn(m.reward + bonus, m.title);
      logMission({ title: m.title, jobId: m.jobId, reward: m.reward + bonus, day: s.day });
      pushMessage('Ishlar', `Bajarildi: ${m.title} · +${formatSom(m.reward + bonus)}`, 'job', false);
      MISSION_HOOKS.complete?.(m.jobId);
      useGame.setState({ mission: null, jobStats: { ...s.jobStats, [m.jobId]: (s.jobStats[m.jobId] ?? 0) + 1 } });
      s.notify(`Ish bajarildi: +${formatSom(m.reward + bonus)}${bonus ? ' (tezlik uchun bonus)' : ''}`, 'good');
      return null;
    }
    s.notify(m.steps[next].label, 'info');
    useGame.setState({ mission: { ...m, stepIndex: next, progress: 0 } });
    return { distance: len(ctx.pos, m.steps[next].pos), target: m.steps[next].pos, holdRatio: 0, blocked: null };
  }
  if (progress !== m.progress) {
    progress = Math.max(0, progress);
    useGame.setState({ mission: { ...m, progress } });
  }
  return { distance, target: step.pos, holdRatio: progress / step.hold, blocked };
}

if (typeof window !== 'undefined') (window as unknown as { __startJob: typeof startJob }).__startJob = startJob;

/** hooks for systems that react to finished jobs (cultural events, reputation, Jasur aka briefing) */
export const MISSION_HOOKS: {
  complete?: (jobId: string) => void;
  onJasurArrive?: (mission: ActiveMission) => void;
  onDisobey?: (reason: string) => void;
} = {};
