import type { Season, WeatherKind } from '@/types';

/** one in-game season lasts this many days: day 1–6 bahor (Navro‘z), 7–12 yoz, 13–18 kuz, 19–24 qish, then the cycle repeats */
export const SEASON_DAYS = 6;
export const SEASONS: Season[] = ['bahor', 'yoz', 'kuz', 'qish'];
export const SEASON_NAMES: Record<Season, string> = { bahor: 'Bahor', yoz: 'Yoz', kuz: 'Kuz', qish: 'Qish' };
export const WEATHER_NAMES: Record<WeatherKind, string> = { clear: 'Ochiq', cloudy: 'Bulutli', rain: 'Yomg‘ir', fog: 'Tuman', wind: 'Shamol', dust: 'Chang' };

/** developer override (Dev panel only, never saved) */
export const SEASON_DEV: { override: Season | null } = { override: null };

export function seasonOf(day: number): Season {
  if (SEASON_DEV.override) return SEASON_DEV.override;
  return SEASONS[Math.floor((Math.max(1, day) - 1) / SEASON_DAYS) % 4];
}

/** southern Uzbekistan: wet spring, dry dusty summer, mild autumn, cold but mostly snow-free winter */
const WEIGHTS: Record<Season, Partial<Record<WeatherKind, number>>> = {
  bahor: { clear: 4, cloudy: 3, rain: 3, wind: 1, fog: 0.5 },
  yoz: { clear: 8, cloudy: 1, wind: 1.5, dust: 1.5 },
  kuz: { clear: 5, cloudy: 3, rain: 1, wind: 1.5, fog: 0.7 },
  qish: { clear: 3, cloudy: 4, rain: 1.5, fog: 2, wind: 1 },
};

export function pickWeather(season: Season, rng = Math.random): WeatherKind {
  const w = Object.entries(WEIGHTS[season]) as [WeatherKind, number][];
  let r = rng() * w.reduce((a, [, v]) => a + v, 0);
  for (const [k, v] of w) if ((r -= v) <= 0) return k;
  return 'clear';
}

/** visual look per season: leaf tint and density, ground tint, sunlight */
export const SEASON_LOOK: Record<Season, { leaf: string; leafAlpha: number; grass: string; steppe: string; sun: number; sunColor: string }> = {
  bahor: { leaf: '#ffffff', leafAlpha: 0.45, grass: '#ffffff', steppe: '#f0f5e4', sun: 1.0, sunColor: '#fffaf0' },
  yoz: { leaf: '#e8e6c4', leafAlpha: 0.45, grass: '#e4dcae', steppe: '#f4e2be', sun: 1.12, sunColor: '#fff3dc' },
  kuz: { leaf: '#ffb45c', leafAlpha: 0.55, grass: '#d8c890', steppe: '#e8d4ae', sun: 0.92, sunColor: '#ffe6c4' },
  qish: { leaf: '#b8a890', leafAlpha: 0.86, grass: '#b8b4a0', steppe: '#d4d0c4', sun: 0.8, sunColor: '#e8f0ff' },
};

/** road grip by weather (tyres reduce the loss, see VehiclePhysics) */
export function roadGrip(w: WeatherKind, season: Season) {
  const base = w === 'rain' ? 0.8 : w === 'dust' ? 0.92 : w === 'fog' ? 0.95 : 1;
  return base * (season === 'qish' ? 0.95 : 1);
}

if (typeof window !== 'undefined') (window as unknown as { __season: unknown }).__season = SEASON_DEV;
