import { describe, expect, it } from 'vitest';
import { readPolicy } from './policy';
import { vinCheckDigitOk } from './vin';

// Synthetic policy texts. The VIN is the textbook check-digit example, not a real car.
const VIN = '1M8GDM9AXKP042788';

const GNP_AUTO = `GNP Seguros
Grupo Nacional Provincial S.A.B.
PÓLIZA DE SEGURO DE AUTOMÓVILES
Póliza No. 12345678901234
Vigencia desde las 12:00 hrs del 15/01/2026 hasta las 12:00 hrs del 15/01/2027
Descripción del vehículo: NISSAN VERSA ADVANCE 4P
Marca: NISSAN   Modelo: 2021
Número de serie: ${VIN}   Placas: ABC-123-D
Paquete: AMPLIA
Forma de pago: ANUAL
Prima total $15,763.50`;

const QUALITAS = `QUALITAS COMPAÑÍA DE SEGUROS
Poliza: 0912345678
Desde 01-MAR-2026   Hasta 01-MAR-2027
VEHICULO CHEVROLET AVEO LS 2019
SERIE 3G1SF2169KS123456
Importe total 9,870.00`;

const AXA_GMM = `AXA Seguros
Gastos Médicos Mayores Individual
Número de póliza: GMM-778899
Vigencia: 1 de enero de 2026 al 1 de enero de 2027
Forma de pago: Mensual
Total a pagar $ 2,100.00`;

describe('readPolicy', () => {
  it('reads a GNP auto policy and its car', () => {
    const { policy, vehicle } = readPolicy(GNP_AUTO);
    expect(policy).toEqual({
      insurer: { value: 'GNP', status: 'leido' },
      line: { value: 'autos', status: 'leido' },
      policy_number: { value: '12345678901234', status: 'leido' },
      start_on: { value: '2026-01-15', status: 'leido' },
      end_on: { value: '2027-01-15', status: 'leido' },
      package: { value: 'Amplia', status: 'leido' },
      payment_frequency: { value: 'Anual', status: 'leido' },
      total_premium: { value: '15763.50', status: 'leido' },
    });
    expect(vehicle).toMatchObject({
      vin: { value: VIN, status: 'leido' },
      plates: { value: 'ABC-123-D', status: 'leido' },
      model_year: { value: '2021', status: 'leido' },
      brand: { value: 'Nissan', status: 'leido' },
      description: { status: 'revisar' },
    });
  });

  it('reads another insurer with month names, and marks a VIN whose check digit fails', () => {
    const { policy, vehicle } = readPolicy(QUALITAS);
    expect(policy.insurer).toEqual({ value: 'Quálitas', status: 'leido' });
    expect(policy.line?.value).toBe('autos');
    expect(policy.policy_number?.value).toBe('0912345678');
    expect(policy.start_on).toEqual({ value: '2026-03-01', status: 'leido' });
    expect(policy.end_on).toEqual({ value: '2027-03-01', status: 'leido' });
    expect(policy.total_premium?.value).toBe('9870.00');
    expect(vehicle.vin?.status).toBe(vinCheckDigitOk('3G1SF2169KS123456') ? 'leido' : 'revisar');
  });

  it('reads a medical policy without a car and with written-out dates', () => {
    const { policy, vehicle } = readPolicy(AXA_GMM);
    expect(policy).toMatchObject({
      insurer: { value: 'AXA', status: 'leido' },
      line: { value: 'gastos_medicos', status: 'leido' },
      policy_number: { value: 'GMM-778899', status: 'leido' },
      start_on: { value: '2026-01-01', status: 'leido' },
      end_on: { value: '2027-01-01', status: 'leido' },
      payment_frequency: { value: 'Mensual', status: 'leido' },
      total_premium: { value: '2100.00', status: 'leido' },
    });
    expect(vehicle).toEqual({});
  });

  it('leaves out what it cannot read and never maps a card number', () => {
    const { policy, vehicle } = readPolicy('Recibo\nTarjeta 4111 1111 1111 1111\nGracias');
    expect(policy).toEqual({});
    expect(vehicle).toEqual({});
    expect(readPolicy('')).toEqual({ policy: {}, vehicle: {} });
  });

  it('pairs two dates a year apart when nothing labels the validity, to review', () => {
    const { policy } = readPolicy('Seguro de Vida\nEmitida 10/01/2026\n15/01/2026 15/01/2027');
    expect(policy.start_on).toEqual({ value: '2026-01-15', status: 'revisar' });
    expect(policy.end_on).toEqual({ value: '2027-01-15', status: 'revisar' });
  });
});

describe('readPolicy validity', () => {
  it('takes the dates of the validity line in printed order, not the issue date', () => {
    const { policy } = readPolicy(
      'VIGENCIA DESDE 15/01/2026 HASTA 15/01/2027\nFECHA DE EMISION 10/01/2026',
    );
    expect(policy.start_on).toEqual({ value: '2026-01-15', status: 'leido' });
    expect(policy.end_on).toEqual({ value: '2027-01-15', status: 'leido' });
  });

  it('does not anchor on an unrelated "hasta" and ignores issue and birth dates', () => {
    const text =
      'DEDUCIBLE HASTA 5%\nFECHA DE EMISION 10/01/2026\nFECHA DE NACIMIENTO 02/03/1980\nLIMITE DE PAGO 10/02/2026';
    expect(readPolicy(text).policy).not.toHaveProperty('start_on');
    const withValidity = `DEDUCIBLE HASTA 5%\nVIGENCIA\n15/01/2026 15/01/2027\nFECHA DE EXPEDICION 10/01/2026`;
    expect(readPolicy(withValidity).policy.start_on).toEqual({
      value: '2026-01-15',
      status: 'leido',
    });
  });

  it('marks to review a labelled pair that is neither a year apart nor desde/hasta', () => {
    const { policy } = readPolicy('VIGENCIA 15/01/2026 15/07/2026');
    expect(policy.start_on).toEqual({ value: '2026-01-15', status: 'revisar' });
    expect(policy.end_on).toEqual({ value: '2026-07-15', status: 'revisar' });
  });
});

describe('readPolicy labels', () => {
  it('skips "póliza" headings and previous policies to find the policy number', () => {
    const number = (text: string): string | undefined =>
      readPolicy(text).policy.policy_number?.value;
    expect(number('POLIZA INDIVIDUAL DE AUTOMOVILES\nPOLIZA: 1234567')).toBe('1234567');
    expect(number('POLIZA ANTERIOR: 11111111\nPOLIZA: 22222222')).toBe('22222222');
    expect(number('RENUEVA A LA POLIZA 11111111\nNo. de póliza 22222222')).toBe('22222222');
    expect(number('Número de póliza: 12345678901234')).toBe('12345678901234');
  });

  it('reads the brand from the next line when the label row is a header', () => {
    const { vehicle } = readPolicy('POLIZA DE AUTOMOVILES\nMARCA TIPO MODELO\nNISSAN VERSA 2021');
    expect(vehicle.brand).toEqual({ value: 'Nissan', status: 'revisar' });
    const header = readPolicy('POLIZA DE AUTOMOVILES\nMARCA SUBMARCA\nMODELO 2021');
    expect(header.vehicle.brand).toBeUndefined();
  });

  it('does not take a bank on the payment card for the insurer', () => {
    const insurer = (text: string): unknown => readPolicy(text).policy.insurer;
    expect(insurer('HDI SEGUROS\nPAGO CON TARJETA BBVA\nCARGO BBVA MENSUAL')).toEqual({
      value: 'HDI',
      status: 'leido',
    });
    expect(insurer('BBVA SEGUROS MEXICO\nTARJETA BANORTE')).toEqual({
      value: 'BBVA Seguros',
      status: 'leido',
    });
    expect(insurer('GNP SEGUROS\nGNP\nREASEGURO AXA')).toEqual({ value: 'GNP', status: 'revisar' });
  });

  it('reads the contractor for a new policy and keeps the printed accents', () => {
    const synthetic = `${GNP_AUTO}
DATOS DEL CONTRATANTE
Nombre: Ana Gómez de la Mora
RFC: GOMA900215XY4
ASEGURADO: Óscar Pérez
RFC: PEAO850426XY2`;
    expect(readPolicy(synthetic).person).toEqual({
      first_names: { value: 'Ana', status: 'revisar' },
      last_name_1: { value: 'Gómez', status: 'revisar' },
      last_name_2: { value: 'de la Mora', status: 'revisar' },
      rfc: { value: 'GOMA900215XY4', status: 'leido' },
    });
    expect(readPolicy('TITULAR: Ana Gómez').person?.first_names?.value).toBe('Ana');
    expect(readPolicy('ASEGURADO: Óscar Pérez\nRFC: PEAO850426XY2').person).toBeUndefined();
  });

  it('takes the total premium, not the total of surcharges', () => {
    const { policy } = readPolicy('IMPORTE TOTAL DE RECARGOS 1,234.00\nPRIMA TOTAL 9,999.00');
    expect(policy.total_premium).toEqual({ value: '9999.00', status: 'leido' });
  });
});

describe('readPolicy RFC check digit', () => {
  it('marks an RFC whose check digit fails for review', () => {
    const synthetic = `CONTRATANTE: Ana Gómez Mora\nRFC: GOMA900215XY1`;
    expect(readPolicy(synthetic).person?.rfc).toEqual({
      value: 'GOMA900215XY1',
      status: 'revisar',
    });
  });
});

// Synthetic policy matching GNP's multi-line tabular PDF layout (no real person or car).
const GNP_TABULAR = `1/3
Fuerza Productora Regular Autos
Amplia
No. Póliza 00000999887766
Versión Renovación
0 0
Vigencia de la Versión
Desde las 12 hrs del 15/Ene/2027
Hasta las 12 hrs del 15/Ene/2028
Duración: 365 días
Descripción
Producción nueva
Petición del asegurado
Detalle de prima
Prima Neta $8,000.00
Importe por Pagar $9,950.00
CONTRATANTE
Código de Cliente Nombre
0123456789
R.F.C. Dirección
GOMA900215XY4
Referencia
Ana Gómez Mora
Roble 42 , Centro, Naucalpan de Juarez,
Mexico, C.P. 53000
SPA644CIANNE26120405259400000999887766 A644GZ
VEHÍCULO ASEGURADO
Descripción Categoría
CIVIC EX SEDAN
Serie 19XFC2F50KE000001
Modelo Placas Motor
2019 ABC123D R18Z1009988
Uso Particular
Procedencia VEHÍCULOS RESIDENTES
Circula en ESTADO DE MEXICO
CONSIDERACIONES IMPORTANTES*
Código de Cliente Conductor Habitual Edad Sexo
0123456789 Ana Gómez Mora 36 Femenino
Conducto de Pago Forma de Pago Moneda Plazo para el Pago
Intermediario Anual Nacional 15 DIAS
Grupo Nacional Provincial S.A.B`;

describe('readPolicy tabular GNP layout and deductions', () => {
  it('extracts holder, address, gender, tabular vehicle, VIN brand and circulation state', () => {
    const result = readPolicy(GNP_TABULAR);
    expect(result.policy).toEqual({
      insurer: { value: 'GNP', status: 'leido' },
      line: { value: 'autos', status: 'leido' },
      policy_number: { value: '00000999887766', status: 'leido' },
      start_on: { value: '2027-01-15', status: 'leido' },
      end_on: { value: '2028-01-15', status: 'leido' },
      package: { value: 'Amplia', status: 'leido' },
      payment_frequency: { value: 'Anual', status: 'leido' },
      total_premium: { value: '9950.00', status: 'leido' },
    });
    expect(result.vehicle).toMatchObject({
      vin: { value: '19XFC2F50KE000001' },
      model_year: { value: '2019', status: 'leido' },
      plates: { value: 'ABC123D', status: 'leido' },
      engine_number: { value: 'R18Z1009988', status: 'leido' },
      brand: { value: 'Honda' },
      description: { value: 'Civic Ex Sedan', status: 'revisar' },
      circulation_state: { value: 'Estado de México', status: 'leido' },
    });
    expect(result.person).toEqual({
      first_names: { value: 'Ana', status: 'revisar' },
      last_name_1: { value: 'Gómez', status: 'revisar' },
      last_name_2: { value: 'Mora', status: 'revisar' },
      rfc: { value: 'GOMA900215XY4', status: 'leido' },
      street: { value: 'Roble', status: 'leido' },
      ext_number: { value: '42', status: 'leido' },
      colony: { value: 'Centro', status: 'leido' },
      municipality: { value: 'Naucalpan de Juarez', status: 'leido' },
      state: { value: 'Estado de México', status: 'leido' },
      country: { value: 'México', status: 'leido' },
      postal_code: { value: '53000', status: 'leido' },
      gender: { value: 'femenino', status: 'leido' },
    });
  });

  it('does not assign driver gender when the habitual driver is a different person', () => {
    const otherDriver = GNP_TABULAR.replace('Ana Gómez Mora 36 Femenino', 'Luis Pérez Ruiz 40 Masculino');
    expect(readPolicy(otherDriver).person?.gender).toBeUndefined();
  });

  it('infers circulation_state from the holder domicile as revisar when Circula en is absent', () => {
    const withoutCircula = GNP_TABULAR.replace('Circula en ESTADO DE MEXICO\n', '');
    expect(readPolicy(withoutCircula).vehicle.circulation_state).toEqual({
      value: 'Estado de México',
      status: 'revisar',
    });
  });

  it('skips placeholder plates like EN TRAMITE in tabular rows and still reads engine_number', () => {
    const pendingPlate = GNP_TABULAR.replace(
      '2019 ABC123D R18Z1009988',
      '2025 EN TRAMITE R18Z1009988',
    );
    const { vehicle } = readPolicy(pendingPlate);
    expect(vehicle.model_year).toEqual({ value: '2025', status: 'leido' });
    expect(vehicle.plates).toBeUndefined();
    expect(vehicle.engine_number).toEqual({ value: 'R18Z1009988', status: 'leido' });
  });
});
