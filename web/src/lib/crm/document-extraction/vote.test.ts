import { describe, expect, it } from 'vitest';
import { read, type ReadFields } from './types';
import { vote } from './vote';

type F = 'first_names' | 'curp' | 'engine_number';
const KEYS: readonly F[] = ['first_names', 'curp', 'engine_number'];
const ok = (value: string) => read(value, true);
const doubt = (value: string) => read(value, false);

describe('vote', () => {
  it('returns a single reading as it is', () => {
    const only: ReadFields<F> = { first_names: ok('Ana') };
    expect(vote([only], KEYS)).toBe(only);
  });

  it('keeps a value every reading agrees on as read', () => {
    expect(vote([{ first_names: ok('Ana') }, { first_names: ok('ANA') }], KEYS)).toEqual({
      first_names: ok('Ana'),
    });
  });

  it('takes the majority and sends a contested value to review', () => {
    const readings: ReadFields<F>[] = [
      { first_names: ok('Ana Son') },
      { first_names: ok('Ana') },
      { first_names: ok('Ana') },
    ];
    expect(vote(readings, KEYS).first_names).toEqual(doubt('Ana'));
  });

  it('sends a value only one reading found to review, unless a check digit proved it', () => {
    const readings: ReadFields<F>[] = [
      { engine_number: ok('24RE770140'), curp: ok('GOMA900215MDFRRN09') },
      {},
    ];
    expect(vote(readings, KEYS)).toEqual({
      engine_number: doubt('24RE770140'),
      curp: ok('GOMA900215MDFRRN09'),
    });
  });

  it('prefers a CURP that passed its check digit over a more frequent one that did not', () => {
    const readings: ReadFields<F>[] = [
      { curp: doubt('GOMA900215MDFRRN05') },
      { curp: doubt('GOMA900215MDFRRN05') },
      { curp: ok('GOMA900215MDFRRN09') },
    ];
    expect(vote(readings, KEYS).curp).toEqual(ok('GOMA900215MDFRRN09'));
  });
});
