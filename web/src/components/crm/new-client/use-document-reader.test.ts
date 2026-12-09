import { describe, expect, it } from 'vitest';
import { newestFirst } from './use-document-reader';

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
