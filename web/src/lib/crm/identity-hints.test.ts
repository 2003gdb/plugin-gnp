import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { birthDateFromRfc, rfcCheckDigitOk, rfcMatchesName } from './identity-hints';
import rfcMatchCases from './rfc-match-cases.json';

const TODAY = '2026-12-13';

interface RfcMatchCase {
  readonly label: string;
  readonly rfc: string;
  readonly first_names: string | null;
  readonly last_name_1: string | null;
  readonly last_name_2: string | null;
  readonly expected: boolean;
}

const matchTable: RfcMatchCase[] = rfcMatchCases.map(([rfc, first, last1, last2, expected]) => {
  const row: Omit<RfcMatchCase, 'label'> = {
    rfc: String(rfc),
    first_names: typeof first === 'string' ? first : null,
    last_name_1: typeof last1 === 'string' ? last1 : null,
    last_name_2: typeof last2 === 'string' ? last2 : null,
    expected: Boolean(expected),
  };
  return {
    ...row,
    label: `${row.rfc} — ${row.first_names ?? 'null'} / ${row.last_name_1 ?? 'null'} / ${row.last_name_2 ?? 'null'} → ${String(row.expected)}`,
  };
});

const sqlTest = readFileSync(
  new URL('../../../supabase/tests/contact_identity_inference.test.sql', import.meta.url),
  'utf8',
);

const sqlLiteral = (value: string | null): string =>
  value === null ? 'null' : `'${value.replaceAll("'", "''")}'`;

function latestSqlRfcMatchesNameSource(): string {
  const dir = new URL('../../../supabase/migrations/', import.meta.url);
  const files = readdirSync(dir)
    .filter((name) => name.endsWith('.sql'))
    .sort()
    .reverse();
  for (const name of files) {
    const content = readFileSync(new URL(name, dir), 'utf8');
    if (/function\s+public\.rfc_matches_name\s*\(/iu.test(content)) return content;
  }
  throw new Error('Could not find public.rfc_matches_name in supabase/migrations');
}

// SAT's public sample RFC (Emma Gómez Díaz) and synthetic ones with a valid check digit.
describe('RFC checks', () => {
  it('accepts the SAT check digit and rejects a misread one', () => {
    expect(rfcCheckDigitOk('GODE561231GR8')).toBe(true);
    expect(rfcCheckDigitOk('mag041126gt8')).toBe(true);
    expect(rfcCheckDigitOk('GODE561231GR9')).toBe(false);
    expect(rfcCheckDigitOk('GODE561231')).toBe(false);
  });

  it('picks the century that makes an adult, and gives up when neither or both do', () => {
    expect(birthDateFromRfc('GODE561231GR8', TODAY)).toBe('1956-12-31');
    expect(birthDateFromRfc('GODE030101GR6', TODAY)).toBe('2003-01-01');
    expect(birthDateFromRfc('GODE150101GR3', TODAY)).toBeNull();
    expect(birthDateFromRfc('GODE990231GR8', TODAY)).toBeNull();
    expect(birthDateFromRfc('MAG041126GT8', TODAY)).toBeNull();
  });

  describe('rfcMatchesName (shared with public.rfc_matches_name)', () => {
    it.each(matchTable)('$label', (entry) => {
      expect(rfcMatchesName(entry.rfc, entry)).toBe(entry.expected);
    });

    it('keeps the SQL test cases in sync with rfc-match-cases.json', () => {
      for (const entry of matchTable) {
        const tuple = `(${sqlLiteral(entry.rfc)}, ${sqlLiteral(entry.first_names)}, ${sqlLiteral(entry.last_name_1)}, ${sqlLiteral(entry.last_name_2)}, ${String(entry.expected)})`;
        expect(sqlTest).toContain(tuple);
      }
    });

    it('keeps the SAT particles list identical in TypeScript and the latest SQL migration', () => {
      const tsSource = readFileSync(new URL('./identity-hints.ts', import.meta.url), 'utf8');
      const tsParticles = /const PARTICLES = new Set\(\s*'([^']+)'\.split\(' '\)/u.exec(
        tsSource,
      )?.[1];
      const sqlParticles = /particles constant text\[\] := string_to_array\('([^']+)', ' '\)/u.exec(
        latestSqlRfcMatchesNameSource(),
      )?.[1];
      expect(tsParticles).toBeTruthy();
      expect(sqlParticles).toBe(tsParticles);
    });
  });
});
