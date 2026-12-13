import { describe, expect, it } from 'vitest';
import {
  formatPolicyDateDraft,
  fromPolicyDate,
  parseTypedPolicyDate,
  toPolicyDate,
} from './policy-date-picker';

describe('policy calendar dates', () => {
  it.each(['2024-02-29', '2026-03-08', '2026-11-01', '2027-11-17'])(
    'keeps the selected calendar day when storing %s',
    (iso) => {
      const date = fromPolicyDate(iso);
      expect(date).toBeInstanceOf(Date);
      if (date !== undefined) expect(toPolicyDate(date)).toBe(iso);
    },
  );

  it.each(['', '2025-02-29', '2026-04-31', '17/11/2026'])(
    'ignores an empty or invalid date (%s)',
    (value) => {
      expect(fromPolicyDate(value)).toBeUndefined();
    },
  );
});

describe('typing a policy date', () => {
  it.each([
    ['1', '1'],
    ['171', '17/1'],
    ['17/112', '17/11/2'],
    ['17112026', '17/11/2026'],
    ['17/11/2026', '17/11/2026'],
    ['7/1/2026', '7/1/2026'],
    ['2026-11-17', '2026-11-17'],
  ])('formats %s while typing as %s', (typed, formatted) => {
    expect(formatPolicyDateDraft(typed)).toBe(formatted);
  });

  it.each([
    ['17/11/2026', '2026-11-17'],
    [' 7/1/2026 ', '2026-01-07'],
    ['17112026', '2026-11-17'],
    ['2024-02-29', '2024-02-29'],
    ['', ''],
  ])('reads %s as %s', (typed, stored) => {
    expect(parseTypedPolicyDate(typed)).toBe(stored);
  });

  it.each(['17/11', '31/04/2026', '29/02/2025', '11/17/2026', '01/01/0000'])(
    'rejects %s',
    (typed) => {
      expect(parseTypedPolicyDate(typed)).toBeUndefined();
    },
  );
});
