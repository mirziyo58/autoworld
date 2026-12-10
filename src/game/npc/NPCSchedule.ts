import type { WeatherKind } from '@/types';

export type Role = 'resident' | 'shopkeeper' | 'vendor' | 'mechanic' | 'courier' | 'office' | 'pedestrian' | 'visitor';
export type PlaceKey = 'home' | 'work' | 'lunch' | 'shop' | 'stroll' | 'event';
export interface Plan { place: PlaceKey; indoors: boolean; anim: string; label: string }

export const ROLE_NAMES: Record<Role, string> = {
  resident: 'mahalla aholisi', shopkeeper: 'do‘kon sotuvchisi', vendor: 'bozor sotuvchisi', mechanic: 'avtousta',
  courier: 'kuryer', office: 'idora xodimi', pedestrian: 'yo‘lovchi', visitor: 'mehmon',
};
const WORK_ANIM: Record<Role, string> = { resident: 'idle_look', shopkeeper: 'talk', vendor: 'bag', mechanic: 'work', courier: 'phone', office: 'phone', pedestrian: 'idle_look', visitor: 'talk' };
const WORK_HOURS: Record<Role, [number, number]> = { resident: [9, 11.5], shopkeeper: [7.5, 19], vendor: [6.5, 17], mechanic: [8, 18], courier: [8, 18], office: [9, 18], pedestrian: [10, 13], visitor: [11, 13] };

/**
 * Lightweight daily routine: a pure function of time, role and weather (so it is identical after save/load).
 * jitter (−0.8…+0.8 h) spreads people so a mahalla does not empty at the same minute.
 */
export function planAt(role: Role, minutes: number, jitter: number, weather: WeatherKind, eventActive: boolean): Plan {
  const h = (((minutes / 60 + jitter) % 24) + 24) % 24;
  const bad = weather === 'rain' || weather === 'dust';
  if (h < 6.2 || h >= 21.5) return { place: 'home', indoors: true, anim: 'idle', label: 'uyda dam olyapti' };
  if (h < 7.0) return { place: 'home', indoors: false, anim: 'idle_look', label: 'ertalab hovli oldida' };
  const [w0, w1] = WORK_HOURS[role];
  const lunch = role !== 'vendor' && role !== 'shopkeeper' && h >= 12.5 && h < 13.5;
  if (lunch) return { place: 'lunch', indoors: false, anim: 'talk', label: 'tushlik qilyapti' };
  if (eventActive && h >= 15 && h < 20 && (role === 'resident' || role === 'visitor' || role === 'pedestrian' || h >= w1)) {
    return { place: 'event', indoors: false, anim: Math.floor(Math.abs(jitter) * 10) % 2 ? 'talk' : 'wave', label: 'tadbirda' };
  }
  if (h >= w0 && h < w1) return { place: 'work', indoors: false, anim: WORK_ANIM[role], label: role === 'resident' ? 'hovlida ish bilan band' : 'ishda' };
  if (h >= w1 && h < w1 + 1.5 && !bad) return { place: 'shop', indoors: false, anim: 'bag', label: 'bozorda xarid qilyapti' };
  if (h >= 18 && h < 21 && !bad && (role === 'resident' || role === 'pedestrian')) return { place: 'stroll', indoors: false, anim: 'talk', label: 'qo‘shnilar bilan suhbatda' };
  return { place: 'home', indoors: bad || h >= 19.5, anim: 'idle_look', label: 'uyida' };
}

/** how many people are out at once, by hour and weather */
export function densityAt(minutes: number, weather: WeatherKind) {
  const h = (minutes / 60) % 24;
  const base = h < 6 || h >= 22 ? 2 : h < 9 ? 10 : h < 18 ? 14 : 10;
  return Math.round(base * (weather === 'rain' ? 0.55 : weather === 'dust' ? 0.7 : 1));
}
