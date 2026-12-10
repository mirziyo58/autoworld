import { useGame } from '@/stores/gameStore';
import { spend } from '@/systems/economy/economy';
import { pushMessage } from '@/systems/phone/phone';
import { VEHICLE_MAP } from '@/config/vehicles';
import { formatSom } from '@/utils/math';
import type { OwnedVehicle } from '@/types';

export type TierKey = 'brakes' | 'tires';
export type OptionKey = 'suspension' | 'lights';

export const TIERS: Record<TierKey, { name: string; levels: string[]; costs: number[]; effect: string }> = {
  brakes: { name: 'Tormozlar', levels: ['Zavod', 'Sport', 'Kuchaytirilgan', 'Poyga'], costs: [0, 2_400_000, 5_200_000, 9_500_000], effect: 'tormozlash kuchi +15% har bosqichda' },
  tires: { name: 'Shinalar', levels: ['Oddiy', 'Yo‘l', 'Sport', 'Yarim slik'], costs: [0, 1_800_000, 4_200_000, 7_800_000], effect: 'tutinish +5%, yomg‘irda sirpanish kamroq' },
};
export const OPTIONS: Record<OptionKey, { name: string; names: string[]; costs: number[] }> = {
  suspension: { name: 'Osma balandligi', names: ['Standart', 'Sport −3 sm', 'Past −6 sm', 'Baland +4 sm'], costs: [900_000, 3_000_000, 5_200_000, 3_400_000] },
  lights: { name: 'Faralar', names: ['Galogen', 'Ksenon', 'LED'], costs: [600_000, 2_600_000, 4_100_000] },
};
/** body offset (m) and grip factor per suspension option */
export const RIDE = [0, -0.03, -0.06, 0.04];
export const RIDE_GRIP = [1, 1.04, 1.07, 0.95];
/** headlight colour, intensity and reach per option */
export const HEADLIGHTS = [
  { color: '#fff3dc', k: 1, dist: 60 },
  { color: '#eef3ff', k: 1.35, dist: 78 },
  { color: '#f6fbff', k: 1.6, dist: 90 },
];

function patchVehicle(uid: string, p: Partial<OwnedVehicle>) {
  const s = useGame.getState();
  useGame.setState({ vehicles: s.vehicles.map((v) => (v.uid === uid ? { ...v, ...p } : v)) });
}

/** price scales with the car's class (cheaper for a small hatchback, dearer for an SUV) */
export function tuningPrice(v: OwnedVehicle, base: number) {
  const price = VEHICLE_MAP[v.specId]?.price ?? 100_000_000;
  return Math.round((base * Math.min(2.2, Math.max(0.6, price / 150_000_000))) / 1000) * 1000;
}

export function nextTierCost(v: OwnedVehicle, k: TierKey) {
  const lvl = v[k] ?? 0;
  return lvl >= 3 ? null : tuningPrice(v, TIERS[k].costs[lvl + 1]);
}

export function buyTier(uid: string, k: TierKey) {
  const v = useGame.getState().vehicles.find((x) => x.uid === uid);
  if (!v) return false;
  const c = nextTierCost(v, k);
  if (c === null) return false;
  const label = `${TIERS[k].name}: ${TIERS[k].levels[(v[k] ?? 0) + 1]} (${VEHICLE_MAP[v.specId]?.name ?? v.specId})`;
  if (!spend(c, label, 'bank')) return false;
  patchVehicle(uid, { [k]: (v[k] ?? 0) + 1 });
  pushMessage('Avtoservis', `${label} o‘rnatildi · ${formatSom(c)}`, 'bank', false);
  useGame.getState().notify(`${label} o‘rnatildi`, 'good');
  return true;
}

export function setOption(uid: string, k: OptionKey, idx: number) {
  const v = useGame.getState().vehicles.find((x) => x.uid === uid);
  if (!v || (v[k] ?? 0) === idx) return false;
  const c = tuningPrice(v, OPTIONS[k].costs[idx]);
  const label = `${OPTIONS[k].name}: ${OPTIONS[k].names[idx]} (${VEHICLE_MAP[v.specId]?.name ?? v.specId})`;
  if (!spend(c, label, 'bank')) return false;
  patchVehicle(uid, { [k]: idx });
  pushMessage('Avtoservis', `${label} · ${formatSom(c)}`, 'bank', false);
  useGame.getState().notify(`${label} o‘rnatildi`, 'good');
  return true;
}

if (typeof window !== 'undefined') (window as unknown as { __tuning: unknown }).__tuning = { buyTier, setOption };
