import type { Vec2 } from '@/types';
import { BOUNDS } from './network';

/**
 * Geographic anchor for real-world G‘uzor, Qashqadaryo, Uzbekistan.
 * Aligns 3D world metres (1:2 game scale => 1 unit = 2.0 real-world metres)
 * with real GPS latitude/longitude coordinates.
 */
export const GUZOR_CENTER = { lat: 38.6212, lng: 66.2481 } as const;

const REAL_METRES_PER_UNIT = 2.0;
const METRES_PER_DEG_LAT = 111_000;
const METRES_PER_DEG_LNG = 111_320 * Math.cos((GUZOR_CENTER.lat * Math.PI) / 180);

export interface LatLngLiteral {
  lat: number;
  lng: number;
}

export function worldToLatLng(x: number, z: number): LatLngLiteral {
  return {
    lat: GUZOR_CENTER.lat - (z * REAL_METRES_PER_UNIT) / METRES_PER_DEG_LAT,
    lng: GUZOR_CENTER.lng + (x * REAL_METRES_PER_UNIT) / METRES_PER_DEG_LNG,
  };
}

export function latLngToWorld(lat: number, lng: number): { pos: Vec2; clamped: boolean } {
  const rawX = ((lng - GUZOR_CENTER.lng) * METRES_PER_DEG_LNG) / REAL_METRES_PER_UNIT;
  const rawZ = -((lat - GUZOR_CENTER.lat) * METRES_PER_DEG_LAT) / REAL_METRES_PER_UNIT;
  const pad = 25;
  const x = Math.max(BOUNDS.x0 + pad, Math.min(BOUNDS.x1 - pad, rawX));
  const z = Math.max(BOUNDS.z0 + pad, Math.min(BOUNDS.z1 - pad, rawZ));
  return {
    pos: { x, z },
    clamped: Math.abs(x - rawX) > 1 || Math.abs(z - rawZ) > 1,
  };
}
