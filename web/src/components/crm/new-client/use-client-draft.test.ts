import { describe, expect, it } from 'vitest';
import { votedDocument } from './read-document';
import { passTexts } from './use-document-reader';

// Synthetic documents only.
const CARD =
  'Factura folio: 12345\nNúmero de serie: 1M8GDM9AXKP042788\nNúmero de motor: X56Y8946\nMarca\nToyota\nModelo 2020';

describe('several readings of one document', () => {
  it('joins each reading across the slot files; a PDF repeats its only text', () => {
    expect(
      passTexts([
        { ok: true, text: 'frente', alternate: 'frente 2' },
        { ok: false, error: 'lectura' },
        { ok: true, text: 'pdf' },
      ]),
    ).toEqual(['frente\npdf', 'frente 2\npdf']);
    expect(passTexts([{ ok: true, text: 'pdf' }])).toEqual(['pdf']);
    expect(passTexts([])).toEqual(['']);
  });

  it('keeps values both readings agree on and sends one-reading values to review', () => {
    const second = CARD.replace('Número de motor: X56Y8946\n', '');
    expect(votedDocument('factura', [CARD, second])?.vehicle).toEqual({
      vin: { value: '1M8GDM9AXKP042788', status: 'leido' },
      engine_number: { value: 'X56Y8946', status: 'revisar' },
      brand: { value: 'Toyota', status: 'leido' },
      model_year: { value: '2020', status: 'leido' },
    });
  });

  it('uses a lone reading as it is and reads nothing from empty text', () => {
    expect(votedDocument('factura', [CARD, ' '])?.vehicle?.['engine_number']?.status).toBe('leido');
    expect(votedDocument('factura', [''])).toBeUndefined();
  });
});
