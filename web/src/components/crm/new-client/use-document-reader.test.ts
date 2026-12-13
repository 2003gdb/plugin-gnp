import { describe, expect, it } from 'vitest';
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
