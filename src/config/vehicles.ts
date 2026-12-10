import type { VehicleCategory, VehicleSpec } from '@/types';
import type { RNG } from '@/utils/math';
import { pick, randInt } from '@/utils/math';

/**
 * AutoWorld transport katalogi:
 * Haqiqiy dunyo uslubidagi zamonaviy sedanlar, krossoverlar, SUVlar, sportkarlar,
 * pikaplar, shuningdek velosipedlar va skuterlar.
 * Saqlangan o‘yinlar buzilmasligi uchun avvalgi IDlar ('lola', 'chumchuq', 'zarafshon', ...) saqlab qolingan.
 */
export const VEHICLES: VehicleSpec[] = [
  // -------------------- SEDANLAR & HETCHBEKLAR --------------------
  {
    id: 'lola',
    name: 'Chevrolet Nexia 3',
    manufacturer: 'Chevrolet',
    year: 2024,
    niche: 'Shahar sedani',
    description: 'Arzon, chidamli va ta’mirlash oson. O‘zbekiston ko‘chalarida eng ko‘p uchraydigan klassik sedan.',
    body: 'sedan',
    price: 128_000_000,
    seats: 5,
    fareFactor: 1,
    perf: { maxSpeedKmh: 190, accel: 4.1, brake: 7.6, steerAngle: 0.6, steerSpeed: 2.7, mass: 1080, grip: 0.96, suspension: 0.6, fuelCapacity: 48, consumption: 8.4 },
    dims: { length: 4.22, width: 1.71, height: 1.47, wheelbase: 2.5, wheelRadius: 0.3, clearance: 0.16 },
    shape: { belt: 0.91, hood: 1.06, trunk: 0.85, wsRun: 0.74, rwRun: 0.56 },
    defaultColor: '#f2f2ef',
    weight: 2.2,
  },
  {
    id: 'chumchuq',
    name: 'Chevrolet Spark',
    manufacturer: 'Chevrolet',
    year: 2024,
    niche: 'Shahar hetchbegi',
    description: 'Ixcham, tejamkor va chaqqon. Tor mahalla ko‘chalarida ham bemalol buriladi.',
    body: 'hatch',
    price: 96_000_000,
    seats: 4,
    fareFactor: 0.9,
    perf: { maxSpeedKmh: 175, accel: 3.8, brake: 7.8, steerAngle: 0.66, steerSpeed: 2.9, mass: 940, grip: 0.96, suspension: 0.58, fuelCapacity: 35, consumption: 6.2 },
    dims: { length: 3.68, width: 1.62, height: 1.52, wheelbase: 2.38, wheelRadius: 0.29, clearance: 0.15 },
    shape: { belt: 0.92, hood: 0.8, trunk: 0.16, wsRun: 0.78, rwRun: 0.22 },
    defaultColor: '#1d9aa3',
    weight: 1.8,
  },
  {
    id: 'zarafshon',
    name: 'Chevrolet Cobalt',
    manufacturer: 'Chevrolet',
    year: 2025,
    niche: 'Oilaviy sedan',
    description: 'Keng yukxona va ishonchli yurish. Oilaviy safarlar va taksi uchun eng mashhur tanlov.',
    body: 'sedan',
    price: 152_000_000,
    seats: 5,
    fareFactor: 1.15,
    perf: { maxSpeedKmh: 205, accel: 4.4, brake: 8.1, steerAngle: 0.58, steerSpeed: 2.6, mass: 1190, grip: 1.01, suspension: 0.54, fuelCapacity: 46, consumption: 7.5 },
    dims: { length: 4.48, width: 1.74, height: 1.51, wheelbase: 2.62, wheelRadius: 0.31, clearance: 0.16 },
    shape: { belt: 0.95, hood: 1.1, trunk: 0.95, wsRun: 0.8, rwRun: 0.62 },
    defaultColor: '#f2f2ef',
    weight: 2.6,
  },
  {
    id: 'bahor',
    name: 'Chevrolet Lacetti / Gentra',
    manufacturer: 'Chevrolet',
    year: 2024,
    niche: 'Klassik sedan',
    description: 'Yumshoq osma va qulay salon. Shahar va trassa yo‘llarida muvozanatli boshqaruv.',
    body: 'sedan',
    price: 168_000_000,
    seats: 5,
    fareFactor: 1.15,
    perf: { maxSpeedKmh: 215, accel: 4.6, brake: 8.2, steerAngle: 0.58, steerSpeed: 2.7, mass: 1240, grip: 1.02, suspension: 0.5, fuelCapacity: 60, consumption: 8.1 },
    dims: { length: 4.52, width: 1.73, height: 1.45, wheelbase: 2.6, wheelRadius: 0.31, clearance: 0.15 },
    shape: { belt: 0.9, hood: 1.12, trunk: 0.9, wsRun: 0.84, rwRun: 0.7 },
    defaultColor: '#16181c',
    weight: 2.1,
  },
  {
    id: 'kia-k5',
    name: 'Kia K5 GT-Line',
    manufacturer: 'Kia',
    year: 2025,
    niche: 'Zamonaviy biznes sedan',
    description: 'O‘tkir LED chiroqlar, sportcha siluet va yuqori dinamika.',
    body: 'sedan',
    price: 365_000_000,
    seats: 5,
    fareFactor: 1.55,
    perf: { maxSpeedKmh: 250, accel: 6.0, brake: 8.9, steerAngle: 0.56, steerSpeed: 2.8, mass: 1470, grip: 1.1, suspension: 0.42, fuelCapacity: 60, consumption: 8.6 },
    dims: { length: 4.9, width: 1.86, height: 1.44, wheelbase: 2.85, wheelRadius: 0.33, clearance: 0.14 },
    shape: { belt: 0.89, hood: 1.24, trunk: 0.96, wsRun: 0.94, rwRun: 0.86 },
    defaultColor: '#4a4f57',
    weight: 1.2,
  },
  {
    id: 'amir',
    name: 'Chevrolet Malibu XL',
    manufacturer: 'Chevrolet',
    year: 2025,
    niche: 'Biznes sedan',
    description: 'Uzun, salobatli va tezkor. Rahbarlar va VIP-taksi haydovchilarining tanlovi.',
    body: 'sedan',
    price: 395_000_000,
    seats: 5,
    fareFactor: 1.65,
    perf: { maxSpeedKmh: 258, accel: 6.3, brake: 9.0, steerAngle: 0.55, steerSpeed: 2.7, mass: 1510, grip: 1.09, suspension: 0.42, fuelCapacity: 60, consumption: 9.0 },
    dims: { length: 4.93, width: 1.85, height: 1.46, wheelbase: 2.83, wheelRadius: 0.33, clearance: 0.15 },
    shape: { belt: 0.91, hood: 1.25, trunk: 1.0, wsRun: 0.95, rwRun: 0.85 },
    defaultColor: '#16181c',
    weight: 1.2,
  },
  {
    id: 'bmw-m5',
    name: 'BMW M5 Competition',
    manufacturer: 'BMW',
    year: 2025,
    niche: 'Sport biznes sedan',
    description: 'V8 quvvat, mukammal muvozanat va aql bovar qilmas tezlanish.',
    body: 'sedan',
    category: 'sports',
    price: 980_000_000,
    seats: 5,
    fareFactor: 1.95,
    perf: { maxSpeedKmh: 305, accel: 7.9, brake: 10.2, steerAngle: 0.54, steerSpeed: 3.0, mass: 1790, grip: 1.26, suspension: 0.32, fuelCapacity: 68, consumption: 12.2 },
    dims: { length: 4.96, width: 1.9, height: 1.45, wheelbase: 2.98, wheelRadius: 0.34, clearance: 0.12 },
    shape: { belt: 0.9, hood: 1.32, trunk: 0.92, wsRun: 0.94, rwRun: 0.84 },
    defaultColor: '#1f4e8c',
    weight: 0.45,
  },
  {
    id: 'mercedes-gt',
    name: 'Mercedes-AMG GT Coupe',
    manufacturer: 'Mercedes-Benz',
    year: 2025,
    niche: 'Superkar',
    description: 'Uzun kapot, past aerodinamik kuzov va poyga ruhi.',
    body: 'sedan',
    category: 'sports',
    price: 1_250_000_000,
    seats: 2,
    fareFactor: 2.1,
    perf: { maxSpeedKmh: 318, accel: 8.4, brake: 10.6, steerAngle: 0.54, steerSpeed: 3.1, mass: 1580, grip: 1.32, suspension: 0.28, fuelCapacity: 65, consumption: 13.4 },
    dims: { length: 4.65, width: 1.94, height: 1.28, wheelbase: 2.68, wheelRadius: 0.34, clearance: 0.11 },
    shape: { belt: 0.82, hood: 1.45, trunk: 0.62, wsRun: 0.95, rwRun: 0.78 },
    defaultColor: '#b8bcc2',
    weight: 0.3,
  },

  // -------------------- SUV, KROSSOVER, PIKAP & FURGON --------------------
  {
    id: 'karvon',
    name: 'Chevrolet Damas',
    manufacturer: 'Chevrolet',
    year: 2024,
    niche: 'Mikroavtobus / kuryer',
    description: 'Kichik, ammo o‘ta sig‘imli. Bozorchilar, kuryerlar va marshrutkachilarning sodiq yordamchisi.',
    body: 'van',
    price: 89_000_000,
    seats: 7,
    fareFactor: 0.95,
    perf: { maxSpeedKmh: 138, accel: 2.9, brake: 6.4, steerAngle: 0.62, steerSpeed: 2.6, mass: 930, grip: 0.86, suspension: 0.82, fuelCapacity: 38, consumption: 8.8 },
    dims: { length: 3.52, width: 1.44, height: 1.9, wheelbase: 1.86, wheelRadius: 0.26, clearance: 0.17 },
    shape: { belt: 0.95, hood: 0.32, trunk: 0.04, wsRun: 0.36, rwRun: 0.05 },
    defaultColor: '#f2f2ef',
    weight: 1.9,
  },
  {
    id: 'qoya',
    name: 'Chevrolet Tracker',
    manufacturer: 'Chevrolet',
    year: 2025,
    niche: 'Ixcham krossover',
    description: 'Baland klirens va qulaylik. Shahar va qishloq yo‘llari uchun ideal.',
    body: 'crossover',
    price: 279_000_000,
    seats: 5,
    fareFactor: 1.3,
    perf: { maxSpeedKmh: 220, accel: 5.1, brake: 8.3, steerAngle: 0.57, steerSpeed: 2.7, mass: 1340, grip: 1.02, suspension: 0.56, fuelCapacity: 48, consumption: 7.9 },
    dims: { length: 4.27, width: 1.79, height: 1.65, wheelbase: 2.57, wheelRadius: 0.34, clearance: 0.2 },
    shape: { belt: 1.05, hood: 1.0, trunk: 0.2, wsRun: 0.78, rwRun: 0.3 },
    defaultColor: '#a3201d',
    weight: 1.4,
  },
  {
    id: 'byd-song',
    name: 'BYD Song Plus DM-i',
    manufacturer: 'BYD',
    year: 2025,
    niche: 'Gibrid krossover',
    description: 'Zamonaviy gibrid krossover: jim yurish, tejamkor sarf va yuqori texnologiyali kuzov.',
    body: 'crossover',
    price: 388_000_000,
    seats: 5,
    fareFactor: 1.5,
    perf: { maxSpeedKmh: 215, accel: 5.8, brake: 8.7, steerAngle: 0.56, steerSpeed: 2.7, mass: 1720, grip: 1.06, suspension: 0.5, fuelCapacity: 60, consumption: 4.8 },
    dims: { length: 4.71, width: 1.89, height: 1.68, wheelbase: 2.76, wheelRadius: 0.35, clearance: 0.19 },
    shape: { belt: 1.06, hood: 1.08, trunk: 0.22, wsRun: 0.84, rwRun: 0.36 },
    defaultColor: '#4a4f57',
    weight: 1.3,
  },
  {
    id: 'burgut',
    name: 'Toyota Land Cruiser Prado',
    manufacturer: 'Toyota',
    year: 2025,
    niche: 'O‘rta SUV',
    description: 'Kuchli ramali yo‘ltanlamas. Uzoq safar, tog‘ yo‘llari va katta oila uchun eng ishonchli tanlov.',
    body: 'suv',
    price: 680_000_000,
    seats: 7,
    fareFactor: 1.7,
    perf: { maxSpeedKmh: 235, accel: 5.5, brake: 8.6, steerAngle: 0.55, steerSpeed: 2.6, mass: 2080, grip: 1.05, suspension: 0.62, fuelCapacity: 80, consumption: 11.2 },
    dims: { length: 4.84, width: 1.92, height: 1.84, wheelbase: 2.85, wheelRadius: 0.38, clearance: 0.23 },
    shape: { belt: 1.16, hood: 1.14, trunk: 0.16, wsRun: 0.78, rwRun: 0.24 },
    defaultColor: '#f2f2ef',
    weight: 0.85,
  },
  {
    id: 'g-class',
    name: 'Mercedes-Benz G63 AMG',
    manufacturer: 'Mercedes-Benz',
    year: 2025,
    niche: 'Lyuks SUV',
    description: 'Afsonaviy geometriya, kuchli V8 dvigatel va obro‘-e’tibor ramzi.',
    body: 'suv',
    price: 1_450_000_000,
    seats: 5,
    fareFactor: 2.2,
    perf: { maxSpeedKmh: 255, accel: 6.9, brake: 9.2, steerAngle: 0.54, steerSpeed: 2.6, mass: 2350, grip: 1.12, suspension: 0.54, fuelCapacity: 90, consumption: 13.8 },
    dims: { length: 4.87, width: 1.98, height: 1.96, wheelbase: 2.89, wheelRadius: 0.39, clearance: 0.24 },
    shape: { belt: 1.24, hood: 1.18, trunk: 0.08, wsRun: 0.56, rwRun: 0.14 },
    defaultColor: '#16181c',
    weight: 0.35,
  },
  {
    id: 'hilux',
    name: 'Toyota Hilux 4x4',
    manufacturer: 'Toyota',
    year: 2024,
    niche: 'Pikap',
    category: 'pickup',
    description: 'Har qanday yuk va qiyin yo‘llarga chidamli kuchli pikap.',
    body: 'suv',
    price: 460_000_000,
    seats: 5,
    fareFactor: 1.4,
    perf: { maxSpeedKmh: 195, accel: 4.7, brake: 8.0, steerAngle: 0.54, steerSpeed: 2.5, mass: 1980, grip: 1.03, suspension: 0.65, fuelCapacity: 80, consumption: 10.5 },
    dims: { length: 5.26, width: 1.86, height: 1.81, wheelbase: 3.08, wheelRadius: 0.37, clearance: 0.24 },
    shape: { belt: 1.14, hood: 1.2, trunk: 1.35, wsRun: 0.72, rwRun: 0.2 },
    defaultColor: '#2f5d3a',
    weight: 0.75,
  },

  // -------------------- VELOSIPEDLAR (VELIKLAR) --------------------
  {
    id: 'velik-city',
    name: 'Shahar Velosipedi (Stels)',
    manufacturer: 'AutoWorld Cycles',
    year: 2025,
    niche: 'Shahar velosipedi',
    category: 'bicycle',
    description: 'Yengil, yoqilg‘isiz va qulay shahar velosipedi. Kuryerlik va sayr uchun ayni muddao.',
    body: 'bicycle',
    price: 1_800_000,
    seats: 1,
    fareFactor: 0.85,
    perf: { maxSpeedKmh: 34, accel: 3.4, brake: 8.5, steerAngle: 0.65, steerSpeed: 3.8, mass: 82, grip: 1.1, suspension: 0.2, fuelCapacity: 100, consumption: 0 },
    dims: { length: 1.76, width: 0.62, height: 1.06, wheelbase: 1.08, wheelRadius: 0.34, clearance: 0.24 },
    shape: { belt: 0.86, hood: 0.34, trunk: 0.2, wsRun: 0.1, rwRun: 0.1 },
    defaultColor: '#1d9aa3',
    weight: 0.45,
  },
  {
    id: 'velik-mtb',
    name: 'Tog‘ Velosipedi (Trek MTB)',
    manufacturer: 'Trek',
    year: 2025,
    niche: 'Tog‘ velosipedi',
    category: 'bicycle',
    description: 'Keng shinalar va mustahkam rama: asfaltda ham, qishloq yo‘lida ham chaqqon.',
    body: 'bicycle',
    price: 3_400_000,
    seats: 1,
    fareFactor: 0.9,
    perf: { maxSpeedKmh: 40, accel: 4.1, brake: 9.2, steerAngle: 0.68, steerSpeed: 4.0, mass: 80, grip: 1.18, suspension: 0.25, fuelCapacity: 100, consumption: 0 },
    dims: { length: 1.82, width: 0.66, height: 1.08, wheelbase: 1.12, wheelRadius: 0.36, clearance: 0.26 },
    shape: { belt: 0.88, hood: 0.36, trunk: 0.2, wsRun: 0.1, rwRun: 0.1 },
    defaultColor: '#d9822b',
    weight: 0.4,
  },
  {
    id: 'velik-sport',
    name: 'Poyga Velosipedi (Carbon Road)',
    manufacturer: 'Specialized',
    year: 2025,
    niche: 'Sport velosiped',
    category: 'bicycle',
    description: 'Ultra-yengil karbon rama va tezkor g‘ildiraklar — 52 km/s gacha tezlik!',
    body: 'bicycle',
    price: 6_200_000,
    seats: 1,
    fareFactor: 0.95,
    perf: { maxSpeedKmh: 52, accel: 4.9, brake: 9.8, steerAngle: 0.62, steerSpeed: 4.2, mass: 75, grip: 1.2, suspension: 0.15, fuelCapacity: 100, consumption: 0 },
    dims: { length: 1.74, width: 0.56, height: 1.02, wheelbase: 1.02, wheelRadius: 0.35, clearance: 0.24 },
    shape: { belt: 0.85, hood: 0.32, trunk: 0.18, wsRun: 0.1, rwRun: 0.1 },
    defaultColor: '#a3201d',
    weight: 0.25,
  },

  // -------------------- SKUTERLAR --------------------
  {
    id: 'scooter-e',
    name: 'Elektr Skuter (Xiaomi Pro)',
    manufacturer: 'Xiaomi',
    year: 2025,
    niche: 'Elektr samokat-skuter',
    category: 'scooter',
    description: 'Ixcham, shovqinsiz elektr skuter. Shahar ichida tirbandliksiz tez yetib borish uchun.',
    body: 'scooter',
    price: 7_500_000,
    seats: 1,
    fareFactor: 0.95,
    perf: { maxSpeedKmh: 48, accel: 4.8, brake: 8.8, steerAngle: 0.68, steerSpeed: 4.0, mass: 92, grip: 1.12, suspension: 0.2, fuelCapacity: 100, consumption: 0.4 },
    dims: { length: 1.38, width: 0.56, height: 1.14, wheelbase: 0.96, wheelRadius: 0.18, clearance: 0.14 },
    shape: { belt: 0.72, hood: 0.25, trunk: 0.15, wsRun: 0.1, rwRun: 0.1 },
    defaultColor: '#16181c',
    weight: 0.5,
  },
  {
    id: 'scooter-vespa',
    name: 'Shahar Skuteri (Vespa Primavera)',
    manufacturer: 'Vespa',
    year: 2025,
    niche: 'Klassik shahar skuteri',
    category: 'scooter',
    description: 'Italiya uslubidagi qulay skuter. Keng o‘rindiq, LED chiroq va tejamkor yurish.',
    body: 'scooter',
    price: 18_500_000,
    seats: 2,
    fareFactor: 1.05,
    perf: { maxSpeedKmh: 88, accel: 5.5, brake: 9.2, steerAngle: 0.62, steerSpeed: 3.6, mass: 185, grip: 1.15, suspension: 0.35, fuelCapacity: 12, consumption: 2.5 },
    dims: { length: 1.92, width: 0.72, height: 1.16, wheelbase: 1.34, wheelRadius: 0.26, clearance: 0.18 },
    shape: { belt: 0.84, hood: 0.36, trunk: 0.22, wsRun: 0.14, rwRun: 0.12 },
    defaultColor: '#f2f2ef',
    weight: 0.55,
  },
  {
    id: 'scooter-maxi',
    name: 'Sport Skuter (Yamaha NMAX)',
    manufacturer: 'Yamaha',
    year: 2025,
    niche: 'Maksim-skuter',
    category: 'scooter',
    description: 'Kuchli 155 kubli skuter — 120 km/s gacha tezlik, kuryerlik va uzoq masofalar uchun.',
    body: 'scooter',
    price: 32_000_000,
    seats: 2,
    fareFactor: 1.15,
    perf: { maxSpeedKmh: 122, accel: 6.4, brake: 9.6, steerAngle: 0.6, steerSpeed: 3.4, mass: 205, grip: 1.2, suspension: 0.38, fuelCapacity: 14, consumption: 2.9 },
    dims: { length: 2.02, width: 0.76, height: 1.18, wheelbase: 1.4, wheelRadius: 0.27, clearance: 0.18 },
    shape: { belt: 0.86, hood: 0.4, trunk: 0.25, wsRun: 0.18, rwRun: 0.14 },
    defaultColor: '#1f4e8c',
    weight: 0.4,
  },
];

export const VEHICLE_MAP: Record<string, VehicleSpec> = Object.fromEntries(VEHICLES.map((v) => [v.id, v]));

const BODY_CATEGORY: Record<string, VehicleCategory> = {
  sedan: 'sedan',
  hatch: 'hatchback',
  van: 'van',
  crossover: 'suv',
  suv: 'suv',
  bicycle: 'bicycle',
  scooter: 'scooter',
};
export const categoryOf = (s: VehicleSpec): VehicleCategory => s.category ?? BODY_CATEGORY[s.body] ?? 'sedan';

export const CATEGORY_NAMES: Record<VehicleCategory, string> = {
  sedan: 'Sedan', hatchback: 'Hetchbek', suv: 'SUV / krossover', pickup: 'Pikap', van: 'Furgon / miniven', truck: 'Yuk mashinasi',
  bus: 'Avtobus', service: 'Xizmat mashinasi', emergency: 'Maxsus xizmat', sports: 'Sport', classic: 'Klassik',
  bicycle: 'Velosiped (Velik)', scooter: 'Skuter',
};

type Template = Pick<VehicleSpec, 'body' | 'dims' | 'shape' | 'perf' | 'price' | 'seats'>;
const T = (body: VehicleSpec['body'], d: number[], sh: number[], p: Partial<VehicleSpec['perf']>, price: number, seats = 5): Template => ({
  body, price, seats,
  dims: { length: d[0], width: d[1], height: d[2], wheelbase: d[3], wheelRadius: d[4], clearance: d[5] },
  shape: { belt: sh[0], hood: sh[1], trunk: sh[2], wsRun: sh[3], rwRun: sh[4] },
  perf: { maxSpeedKmh: 190, accel: 4.2, brake: 8, steerAngle: 0.58, steerSpeed: 2.6, mass: 1300, grip: 1, suspension: 0.55, fuelCapacity: 50, consumption: 8, ...p },
});
/** sensible physics/size defaults per category; vehicle.json may override any field */
export const CATEGORY_TEMPLATES: Record<VehicleCategory, Template> = {
  sedan: T('sedan', [4.5, 1.78, 1.47, 2.7, 0.32, 0.15], [0.93, 1.1, 0.9, 0.82, 0.65], {}, 180_000_000),
  hatchback: T('hatch', [4.0, 1.72, 1.48, 2.5, 0.31, 0.15], [0.92, 0.9, 0.18, 0.8, 0.25], { maxSpeedKmh: 180, mass: 1100 }, 140_000_000),
  suv: T('suv', [4.6, 1.85, 1.7, 2.72, 0.36, 0.21], [1.08, 1.05, 0.18, 0.8, 0.28], { maxSpeedKmh: 200, mass: 1650, consumption: 10 }, 420_000_000),
  pickup: T('suv', [5.3, 1.9, 1.8, 3.1, 0.38, 0.24], [1.12, 1.2, 0.2, 0.75, 0.25], { maxSpeedKmh: 175, mass: 2000, consumption: 11 }, 380_000_000),
  van: T('van', [4.9, 1.9, 1.95, 3.0, 0.32, 0.18], [0.98, 0.5, 0.05, 0.45, 0.05], { maxSpeedKmh: 150, mass: 1900, suspension: 0.8 }, 300_000_000, 8),
  truck: T('van', [7.4, 2.4, 3.0, 4.2, 0.5, 0.3], [1.35, 0.6, 0.05, 0.4, 0.05], { maxSpeedKmh: 110, accel: 1.8, brake: 6, mass: 7500, grip: 0.85, suspension: 0.85, fuelCapacity: 200, consumption: 25 }, 700_000_000, 2),
  bus: T('van', [11, 2.5, 3.1, 6.0, 0.5, 0.3], [1.3, 0.4, 0.05, 0.35, 0.05], { maxSpeedKmh: 100, accel: 1.5, brake: 5.5, steerAngle: 0.5, mass: 11000, grip: 0.8, suspension: 0.8, fuelCapacity: 250, consumption: 30 }, 1_200_000_000, 40),
  service: T('van', [5.2, 2.0, 2.2, 3.2, 0.34, 0.2], [1.0, 0.55, 0.05, 0.45, 0.05], { maxSpeedKmh: 140, mass: 2300 }, 320_000_000, 3),
  emergency: T('sedan', [4.8, 1.85, 1.5, 2.8, 0.33, 0.15], [0.94, 1.2, 0.95, 0.9, 0.8], { maxSpeedKmh: 210, mass: 1600 }, 450_000_000),
  sports: T('sedan', [4.4, 1.92, 1.25, 2.6, 0.34, 0.11], [0.8, 1.35, 0.7, 0.95, 0.75], { maxSpeedKmh: 290, accel: 7.5, brake: 10, mass: 1450, grip: 1.25, suspension: 0.3 }, 1_500_000_000, 2),
  classic: T('sedan', [4.6, 1.8, 1.42, 2.7, 0.33, 0.17], [0.92, 1.25, 1.0, 0.75, 0.6], { maxSpeedKmh: 160, accel: 3, mass: 1250, grip: 0.9 }, 120_000_000),
  bicycle: T('bicycle', [1.76, 0.62, 1.06, 1.08, 0.34, 0.24], [0.86, 0.34, 0.2, 0.1, 0.1], { maxSpeedKmh: 38, accel: 3.8, brake: 9, steerAngle: 0.65, steerSpeed: 4.0, mass: 80, grip: 1.15, suspension: 0.2, fuelCapacity: 100, consumption: 0 }, 2_500_000, 1),
  scooter: T('scooter', [1.9, 0.72, 1.15, 1.32, 0.25, 0.18], [0.84, 0.35, 0.2, 0.14, 0.12], { maxSpeedKmh: 90, accel: 5.5, brake: 9.2, steerAngle: 0.62, steerSpeed: 3.6, mass: 180, grip: 1.15, suspension: 0.35, fuelCapacity: 12, consumption: 2.5 }, 16_000_000, 2),
};

export interface CatalogEntry {
  /** optional lighter model (path relative to the vehicles folder) for Low presets */
  modelLow?: string;
  id: string;
  name: string;
  category: VehicleCategory;
  model: string;
  price?: number;
  seats?: number;
  weight?: number;
  rotateY?: number;
  dims?: Partial<VehicleSpec['dims']>;
  perf?: Partial<VehicleSpec['perf']>;
  description?: string;
  license: { title: string; author: string; license: string; source: string; downloaded?: string; modifications?: string };
}

/** add vehicles from the catalog (public/assets/vehicles/catalog.json) to the game */
/** `lowDetail`: use the entry's lighter `modelLow` file when it has one (Low / mobile presets) */
export function registerVehicles(list: CatalogEntry[], base: string, lowDetail = false) {
  const added: string[] = [];
  for (const e of list) {
    const t = CATEGORY_TEMPLATES[e.category] ?? CATEGORY_TEMPLATES.sedan;
    if (!e.id || !e.model || !e.license?.license) continue;
    const spec: VehicleSpec = {
      id: e.id, name: e.name, niche: CATEGORY_NAMES[e.category] ?? e.category, description: e.description ?? `${e.license.title} — ${e.license.author}`,
      body: t.body, price: e.price ?? t.price, seats: e.seats ?? t.seats, fareFactor: 1 + Math.min(1, (e.price ?? t.price) / 1e9),
      perf: { ...t.perf, ...e.perf }, dims: { ...t.dims, ...e.dims }, shape: t.shape, defaultColor: '#f2f2ef',
      category: e.category, modelUrl: base + (lowDetail && e.modelLow ? e.modelLow : e.model), rotateY: e.rotateY ?? 0, weight: e.weight ?? 1, license: e.license,
    };
    const i = VEHICLES.findIndex((v) => v.id === spec.id);
    if (i >= 0) VEHICLES[i] = spec;
    else VEHICLES.push(spec);
    VEHICLE_MAP[spec.id] = spec;
    added.push(spec.id);
  }
  return added;
}

export const PAINT_COLORS = [
  { name: 'Oq', hex: '#f2f2ef' },
  { name: 'Kumush', hex: '#b8bcc2' },
  { name: 'Grafit', hex: '#4a4f57' },
  { name: 'Qora', hex: '#16181c' },
  { name: 'Qizil', hex: '#a3201d' },
  { name: 'Bordo', hex: '#5e1a24' },
  { name: 'Ko‘k', hex: '#1f4e8c' },
  { name: 'Firuza', hex: '#1d9aa3' },
  { name: 'Yashil', hex: '#2f5d3a' },
  { name: 'Qum', hex: '#c9b48a' },
  { name: 'To‘q sariq', hex: '#d9822b' },
  { name: 'Oltin', hex: '#b8954a' },
] as const;

export const WHEEL_STYLES = [
  { name: 'Po‘lat', color: '#3a3d42', metal: 0.4, rough: 0.6, spokes: 0 },
  { name: 'Kumush disk', color: '#c9ccd1', metal: 0.95, rough: 0.25, spokes: 5 },
  { name: 'Qora sport', color: '#1a1b1e', metal: 0.6, rough: 0.35, spokes: 10 },
  { name: 'Oltin disk', color: '#c5a253', metal: 1, rough: 0.2, spokes: 6 },
] as const;

export const TINT_LEVELS = [
  { name: 'Tiniq', opacity: 0.62 },
  { name: 'O‘rta', opacity: 0.78 },
  { name: 'To‘q', opacity: 0.9 },
] as const;

/** Uzbek region codes used on plates */
export const PLATE_REGIONS = ['01', '10', '20', '25', '30', '40', '50', '60', '70', '75', '80', '85', '90', '95'];

const PLATE_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVXYZ';

/** Private: "70 A 123 BC"  ·  Company: "70 123 ABC" */
export function isValidPlate(p: string) {
  return /^\d{2} [A-Z] \d{3} [A-Z]{2}$/.test(p) || /^\d{2} \d{3} [A-Z]{3}$/.test(p);
}

export function normalizePlate(raw: string) {
  return raw.toUpperCase().replace(/[^A-Z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
}

export function randomPlate(rng: RNG) {
  const L = () => PLATE_LETTERS[randInt(rng, 0, PLATE_LETTERS.length - 1)];
  const d3 = String(randInt(rng, 1, 999)).padStart(3, '0');
  return `${pick(rng, PLATE_REGIONS)} ${L()} ${d3} ${L()}${L()}`;
}

/** Traffic colour mix — Uzbek roads are famously white */
export const TRAFFIC_COLORS = ['#f2f2ef', '#f2f2ef', '#f2f2ef', '#f2f2ef', '#b8bcc2', '#b8bcc2', '#16181c', '#4a4f57', '#1f4e8c', '#a3201d', '#c9b48a'];
