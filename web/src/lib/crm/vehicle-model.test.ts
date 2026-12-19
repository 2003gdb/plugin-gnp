import { describe, expect, it } from 'vitest';
import { vehicleModelLabel } from './vehicle-model';

const label = (brand: string | null, description: string | null): string | null =>
  vehicleModelLabel({ brand, description });

describe('vehicleModelLabel', () => {
  it.each([
    ['VW', 'JETTA TRENDLINE L5 2.5 STD', 'VW Jetta'],
    ['NISSAN', 'NISSAN VERSA ADVANCE STD', 'Nissan Versa'],
    ['VW', 'VOLKSWAGEN VENTO HIGHLINE STD', 'VW Vento'],
    ['MAZDA', 'CX-5 S GRAND TOURING AUT.', 'Mazda CX-5'],
    ['MAZDA', 'MAZDA 3S STD 5 PTAS C/A.AC', 'Mazda 3S'],
    ['MAZDA', '2 I GRAND TOURING HB L4 1.5 AUT', 'Mazda 2'],
    ['HONDA', 'CR-V 2.4L EXL NAVI', 'Honda CR-V'],
    ['NISSAN', 'X-TRAIL SENSE', 'Nissan X-Trail'],
    ['TOYOTA', 'TOYOTA RAV4 L C/A AC V/P Q/C AUT.', 'Toyota RAV4'],
    ['KIA', 'RIO EX L4 1.6 5P AUT', 'Kia Rio'],
    ['CHEVROLET', 'CHEVROLET CHEVY C2 3P BASE STD.', 'Chevrolet Chevy'],
    ['JEEP', 'GRAND CHEROKEE LIMITED 4X2', 'Jeep Grand Cherokee'],
    ['NISSAN', 'V DRIVE 1.6 AUDIO STD', 'Nissan V Drive'],
    ['VW', 'T CROSS COMFORTLINE 1.6L 110HP TIP.', 'VW T Cross'],
    ['VW GOLF', 'VW NUEVO GOLF A4 STD.', 'VW Golf'],
    ['HONDA', 'NVA. CR-V EX', 'Honda CR-V'],
    ['FORD', '(I)FORD MONDEO V6 GHIA V/P Q/C AUT', 'Ford Mondeo'],
    ['BYD', 'BD BYD DOLPHIN MINI PLUS 5P ELECTRICO FWD AUT.', 'BYD Dolphin'],
    ['MV', 'AGUSTA BRUTALE 800 DRAGSTER CC798', 'MV Agusta Brutale'],
    ['MERCEDES BENZ', 'CLASE CLS 450 4MATIC', 'Mercedes-Benz Clase CLS'],
    ['HARLEY DAVIDSON', 'XL1200X SPORTSTER', 'Harley Davidson XL1200X'],
    ['FIAT', 'FIAT 500 LOUNGE', 'Fiat 500'],
    [null, 'ATTITUDE', 'Attitude'],
    ['ANTIGUO', 'VALIANT', 'Valiant'],
  ])('%s + %s → %s', (brand, description, expected) => {
    expect(label(brand, description)).toBe(expected);
  });

  it.each([
    ['SUZUKI', 'RESPONSABILIDAD CIVIL'],
    ['NISSAN', 'SEDAN'],
    ['LEGALIZADO', 'LEGALIZADO ANTIGUO'],
    [null, 'PRODUCCION NUEVA'],
    ['MG', 'ELEGANCE 1.5 CVT'],
    ['RENAULT', 'RENAULT'],
    ['VW', null],
    [null, null],
  ])('%s + %s → no model', (brand, description) => {
    expect(label(brand, description)).toBeNull();
  });
});
