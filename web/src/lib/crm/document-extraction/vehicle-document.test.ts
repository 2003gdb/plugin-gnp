import { describe, expect, it } from 'vitest';
import { readVehicleDocument } from './vehicle-document';

describe('vehicle document extraction', () => {
  it('reads six labelled values on a circulation card, including adjacent columns', () => {
    const fields = readVehicleDocument(
      'NIV: 1M8GDM9AXKP042788\nNo. de motor: AB-123456 Placas ABC-123-A\nAño modelo: 2021 Marca: Alfa Romeo Versión: GIULIA TI 2.0',
    );
    expect(fields).toMatchObject({
      vin: { value: '1M8GDM9AXKP042788' },
      engine_number: { value: 'AB-123456' },
      plates: { value: 'ABC-123-A' },
      model_year: { value: '2021' },
      brand: { value: 'Alfa Romeo' },
      version: { value: 'GIULIA TI 2.0' },
    });
  });
  it('takes identity from vehicle labels on an invoice and leaves missing plates blank', () => {
    expect(
      readVehicleDocument(
        'Factura folio: 12345\nFecha: 2025-10-21\nNúmero de serie: 1M8GDM9AXKP042788\nNúmero de motor: X56Y8946\nMarca\nToyota\nModelo 2020\nVersión LE',
      ),
    ).toEqual({
      vin: { status: 'leido', value: '1M8GDM9AXKP042788' },
      engine_number: { status: 'leido', value: 'X56Y8946' },
      brand: { status: 'leido', value: 'Toyota' },
      model_year: { status: 'leido', value: '2020' },
      version: { status: 'leido', value: 'LE' },
    });
  });
  it('distinguishes the invoice format version from the trim on the same invoice', () => {
    expect(
      readVehicleDocument('CFDI versión 4.0\nMarca: Nissan Versión: ADVANCE CVT').version?.value,
    ).toBe('ADVANCE CVT');
  });
  it('leaves invoice numbers, dates of issue and unlabeled serial-like tokens out', () => {
    expect(
      readVehicleDocument(
        'Factura: 1M8GDM9AXKP042788\nFecha de emisión: 2021-03-01\nMotor: GASOLINA',
      ),
    ).toEqual({});
  });
  it('reads circulation_state from an explicit label or issuing state header', () => {
    expect(
      readVehicleDocument(
        'GOBIERNO DE LA CIUDAD DE MEXICO\nTARJETA DE CIRCULACION\nPlacas: A12-BCD\nModelo: 2022',
      ).circulation_state,
    ).toEqual({ value: 'Ciudad de México', status: 'revisar' });
    expect(
      readVehicleDocument('Entidad federativa: Jalisco\nPlacas: JAA-1234').circulation_state,
    ).toEqual({ value: 'Jalisco', status: 'leido' });
  });

  it('reads a circulation card printed as a table: values under their column titles', () => {
    const card = [
      'Vehículo (Marca y Línea)',
      'SINTETICA AUTO 5 PUERTAS',
      'Serie Vehicular RFC Operador',
      '1M8GDM9AXKP042788 XAXX010101',
    ].join('\n');
    const fields = readVehicleDocument(card.replace('Serie', 'Sere'));
    expect(fields.vin).toEqual({ value: '1M8GDM9AXKP042788', status: 'leido' });
    // "Marca y Línea" leaves a lone "Y" as the brand: never a brand.
    expect(fields.brand?.value).not.toBe('Y');
  });

  it('reads a known brand followed by noise, and only the first word of an unknown one', () => {
    expect(readVehicleDocument('Marca: TOYOTA TO CAMIONETAS POCEDENCA').brand).toEqual({
      value: 'Toyota',
      status: 'leido',
    });
    expect(readVehicleDocument('Marca: ITALIKA DT 150 SPORT').brand).toEqual({
      value: 'Italika',
      status: 'revisar',
    });
  });

  it('keeps only the letters of a brand followed by noise', () => {
    expect(readVehicleDocument('Marca: TOYOTA =:- TPDICAMIONETAS 7-11').brand).toEqual({
      value: 'Toyota',
      status: 'leido',
    });
  });
});
