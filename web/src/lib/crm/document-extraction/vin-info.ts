// Unambiguous VIN metadata: WMI (first 3 chars) -> brand, and ISO 3779 10th char -> model year.
// Rebadged WMIs shared across brands in Mexico (e.g. ML3, KMH, MAL) are intentionally omitted.
const WMI_BRAND: Readonly<Record<string, string>> = {
  // Acura
  '19U': 'Acura',
  '5J8': 'Acura',
  // Alfa Romeo
  ZAR: 'Alfa Romeo',
  // Audi
  WAU: 'Audi',
  WA1: 'Audi',
  // BMW
  WBA: 'BMW',
  WBS: 'BMW',
  WB1: 'BMW',
  WB3: 'BMW',
  '3MW': 'BMW',
  '5UX': 'BMW',
  // Buick
  '1G4': 'Buick',
  KL4: 'Buick',
  // BYD
  LC0: 'BYD',
  LGX: 'BYD',
  // Cadillac
  '1G6': 'Cadillac',
  '1GY': 'Cadillac',
  // Changan
  LS5: 'Changan',
  // Chevrolet
  '1G1': 'Chevrolet',
  '1GC': 'Chevrolet',
  '1GN': 'Chevrolet',
  '2G1': 'Chevrolet',
  '3G1': 'Chevrolet',
  '3GC': 'Chevrolet',
  '3GN': 'Chevrolet',
  '93C': 'Chevrolet',
  KL1: 'Chevrolet',
  KL2: 'Chevrolet',
  KL8: 'Chevrolet',
  LSG: 'Chevrolet',
  LZW: 'Chevrolet',
  MA6: 'Chevrolet',
  // Chirey / Omoda / Jaecoo
  LVV: 'Chirey',
  // Chrysler
  '2C4': 'Chrysler',
  // Dodge
  '1B3': 'Dodge',
  '1C3': 'Dodge',
  '2C3': 'Dodge',
  '3C4': 'Dodge',
  '3C7': 'Dodge',
  '3D4': 'Dodge',
  // Fiat
  '3C3': 'Fiat',
  '9BD': 'Fiat',
  ZFA: 'Fiat',
  // Ford
  '1FA': 'Ford',
  '1FM': 'Ford',
  '1FT': 'Ford',
  '2FM': 'Ford',
  '3FA': 'Ford',
  MAJ: 'Ford',
  WF0: 'Ford',
  // Geely
  LB3: 'Geely',
  // GMC
  '1GT': 'GMC',
  '3GT': 'GMC',
  // Harley-Davidson
  '5HD': 'Harley-Davidson',
  // Honda
  '19X': 'Honda',
  '1HG': 'Honda',
  '2HG': 'Honda',
  '3CZ': 'Honda',
  '3H1': 'Honda',
  '3HG': 'Honda',
  '5FN': 'Honda',
  '5J6': 'Honda',
  '5KB': 'Honda',
  '93H': 'Honda',
  JHM: 'Honda',
  LUC: 'Honda',
  MAK: 'Honda',
  ME4: 'Honda',
  MRH: 'Honda',
  SHH: 'Honda',
  // Hyundai
  '3H3': 'Hyundai',
  '5NM': 'Hyundai',
  '5NP': 'Hyundai',
  KM8: 'Hyundai',
  MB2: 'Hyundai',
  // Infiniti
  JNK: 'Infiniti',
  '3PC': 'Infiniti',
  // JAC
  LJ1: 'JAC',
  // Jaguar
  SAJ: 'Jaguar',
  // Jeep
  '1C4': 'Jeep',
  '1J4': 'Jeep',
  '988': 'Jeep',
  // Kawasaki
  JK4: 'Kawasaki',
  JKB: 'Kawasaki',
  // Kia
  '3KP': 'Kia',
  '5XY': 'Kia',
  KNA: 'Kia',
  KND: 'Kia',
  MZB: 'Kia',
  U6Y: 'Kia',
  // Land Rover
  SAL: 'Land Rover',
  // Lexus
  '2T2': 'Lexus',
  JTH: 'Lexus',
  JTJ: 'Lexus',
  // Lincoln
  '1LN': 'Lincoln',
  '5LM': 'Lincoln',
  '5LT': 'Lincoln',
  // Mazda
  '1YV': 'Mazda',
  '3MD': 'Mazda',
  '3MJ': 'Mazda',
  '3MV': 'Mazda',
  '3MZ': 'Mazda',
  '7MM': 'Mazda',
  JM1: 'Mazda',
  JM3: 'Mazda',
  // Mercedes-Benz
  '3MB': 'Mercedes-Benz',
  '4JG': 'Mercedes-Benz',
  W1K: 'Mercedes-Benz',
  W1N: 'Mercedes-Benz',
  WDB: 'Mercedes-Benz',
  WDD: 'Mercedes-Benz',
  // MG
  LSJ: 'MG',
  // Mini
  WMW: 'Mini',
  // Mitsubishi
  JA3: 'Mitsubishi',
  JA4: 'Mitsubishi',
  JE3: 'Mitsubishi',
  JE4: 'Mitsubishi',
  MK2: 'Mitsubishi',
  MMB: 'Mitsubishi',
  // Nissan
  '1N4': 'Nissan',
  '1N6': 'Nissan',
  '3N1': 'Nissan',
  '3N6': 'Nissan',
  '3N8': 'Nissan',
  JN1: 'Nissan',
  JN6: 'Nissan',
  JN8: 'Nissan',
  MDH: 'Nissan',
  SJN: 'Nissan',
  // Peugeot
  '936': 'Peugeot',
  VF3: 'Peugeot',
  // Porsche
  WP0: 'Porsche',
  WP1: 'Porsche',
  // Renault
  '3BN': 'Renault',
  '8A1': 'Renault',
  '93Y': 'Renault',
  '9FB': 'Renault',
  KNM: 'Renault',
  VF1: 'Renault',
  // SEAT
  VSS: 'SEAT',
  // Subaru
  JF1: 'Subaru',
  JF2: 'Subaru',
  // Suzuki
  JS1: 'Suzuki',
  JS2: 'Suzuki',
  JS3: 'Suzuki',
  MA3: 'Suzuki',
  MB8: 'Suzuki',
  MBH: 'Suzuki',
  MHY: 'Suzuki',
  // Tesla
  '5YJ': 'Tesla',
  '7SA': 'Tesla',
  LRW: 'Tesla',
  // Toyota
  '2T1': 'Toyota',
  '2T3': 'Toyota',
  '3MY': 'Toyota',
  '3TY': 'Toyota',
  '4T1': 'Toyota',
  '4T3': 'Toyota',
  '5TD': 'Toyota',
  '5TF': 'Toyota',
  '5YF': 'Toyota',
  JT2: 'Toyota',
  JTD: 'Toyota',
  JTE: 'Toyota',
  JTM: 'Toyota',
  MHF: 'Toyota',
  MHK: 'Toyota',
  MR2: 'Toyota',
  // Volkswagen
  '1VW': 'Volkswagen',
  '3VV': 'Volkswagen',
  '3VW': 'Volkswagen',
  '9BW': 'Volkswagen',
  MEX: 'Volkswagen',
  WV1: 'Volkswagen',
  WV2: 'Volkswagen',
  WVW: 'Volkswagen',
  // Volvo
  YV1: 'Volvo',
  YV4: 'Volvo',
  // Yamaha
  MH3: 'Yamaha',
};

/** Every brand the VIN table knows, longest first ("Land Rover" before a shorter match). */
export const KNOWN_BRANDS: readonly string[] = [...new Set(Object.values(WMI_BRAND))].sort(
  (a, b) => b.length - a.length,
);

const YEAR_CODES = 'ABCDEFGHJKLMNPRSTVWXY123456789';

/** Brand implied by an unambiguous 3-character VIN WMI, or undefined. */
export function vinBrand(vin: string): string | undefined {
  const clean = vin.trim().toUpperCase();
  if (clean.length !== 17) return undefined;
  return WMI_BRAND[clean.slice(0, 3)];
}

/**
 * Model year from the 10th VIN character (ISO 3779 30-year cycle), resolved into the modern insured
 * window `[nowYear - 28 .. nowYear + 1]` so cars up to ~28 years old map unambiguously.
 */
export function vinModelYear(
  vin: string,
  nowYear: number = new Date().getUTCFullYear(),
): string | undefined {
  const clean = vin.trim().toUpperCase();
  if (clean.length !== 17) return undefined;
  const idx = YEAR_CODES.indexOf(clean.charAt(9));
  if (idx < 0) return undefined;
  const minYear = nowYear - 28;
  const maxYear = nowYear + 1;
  for (const base of [1980, 2010, 2040]) {
    const year = base + idx;
    if (year >= minYear && year <= maxYear) return String(year);
  }
  return undefined;
}
