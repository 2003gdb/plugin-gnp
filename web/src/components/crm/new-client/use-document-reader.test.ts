import { describe, expect, it } from 'vitest';
import { incompleteIneBlocksStep, intakeStepTitle } from './intake-flow';
import { newestFirst, reviewedOriginal, type SelectedDocument } from './use-document-reader';

// Synthetic texts only.
describe('document reader texts', () => {
  it('puts a new upload before the older one, so its values win', () => {
    expect(newestFirst(['NOMBRE VIEJO'], ['NOMBRE NUEVO'])).toEqual([
      'NOMBRE NUEVO',
      'NOMBRE VIEJO',
    ]);
  });

  it('keeps the front and the back when they come as separate photos', () => {
    const front = newestFirst([], ['FRENTE']);
    expect(newestFirst(front, ['VUELTA'])).toEqual(['VUELTA', 'FRENTE']);
  });

  it('keeps the order of files picked together', () => {
    expect(newestFirst(['ANTES'], ['UNO', 'DOS'])).toEqual(['UNO', 'DOS', 'ANTES']);
  });
});

describe('original file selection', () => {
  const file = new File(['unreadable'], 'original.pdf', { type: 'application/pdf' });

  it.each(['domicilio', 'poliza', 'factura', 'tarjeta'] as const)(
    'retains an unreadable %s for the client record',
    (slot) => {
      const document: SelectedDocument = { id: 'original', slot, file };
      const kept = reviewedOriginal(document, { ok: false, error: 'pdf-sin-texto' }, []);
      expect(kept).toEqual({ document });
      if ('document' in kept) expect(kept.document.file).toBe(file);
    },
  );

  it('reviews a front alone (the back is optional) and asks for the front after a back', () => {
    const front: SelectedDocument = { id: 'front', slot: 'ine', file, sides: ['frente'] };
    const back: SelectedDocument = { id: 'back', slot: 'ine', file, sides: ['vuelta'] };
    expect(intakeStepTitle('identity', [], false)).toBe('Sube foto de la INE');
    expect(intakeStepTitle('identity', [front], false)).toBe('Revisa los datos de la INE');
    expect(intakeStepTitle('identity', [back], false)).toBe('Sube el frente de la INE');
    expect(intakeStepTitle('identity', [front, back], false)).toBe('Revisa los datos de la INE');
  });

  it('blocks advancement and saving only when the INE has a back without its front', () => {
    const front: SelectedDocument = { id: 'front', slot: 'ine', file, sides: ['frente'] };
    const back: SelectedDocument = { id: 'back', slot: 'ine', file, sides: ['vuelta'] };
    for (const step of ['identity', 'review'] as const) {
      expect(incompleteIneBlocksStep(step, [])).toBe(false);
      expect(incompleteIneBlocksStep(step, [front])).toBe(false);
      expect(incompleteIneBlocksStep(step, [back])).toBe(true);
      expect(incompleteIneBlocksStep(step, [front, back])).toBe(false);
      expect(incompleteIneBlocksStep(step, [{ ...front, sides: ['frente', 'vuelta'] }])).toBe(
        false,
      );
    }
  });

  it('requires a recognized INE side even when the file can be stored', () => {
    const document: SelectedDocument = { id: 'original', slot: 'ine', file };
    expect(reviewedOriginal(document, { ok: false, error: 'lectura' }, [])).toHaveProperty(
      'problem',
    );
    const front = reviewedOriginal(document, { ok: true, text: 'CREDENCIAL PARA VOTAR' }, []);
    expect(front).toMatchObject({ document: { file, sides: ['frente'] } });
    if ('document' in front)
      expect(
        reviewedOriginal(document, { ok: true, text: 'CREDENCIAL PARA VOTAR' }, [front.document]),
      ).toHaveProperty('problem');
  });
});
