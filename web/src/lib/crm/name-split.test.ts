import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import cases from './name-split-cases.json';
import { splitFullName } from './name-split';

const sqlTest = readFileSync(
  new URL('../../../supabase/tests/contact_identity_inference.test.sql', import.meta.url),
  'utf8',
);
type Case = readonly [name: string, expected: readonly string[] | null];
const table: Case[] = cases.map(([name, expected]) => [
  String(name),
  Array.isArray(expected) ? expected : null,
]);

describe('splitFullName', () => {
  it.each(table)('%s', (name, expected) => {
    expect(splitFullName(name)).toEqual(expected);
  });

  it('the SQL test checks the same cases as public.split_contact_name', () => {
    for (const [name] of table) expect(sqlTest).toContain(`('${name}'`);
  });
});
