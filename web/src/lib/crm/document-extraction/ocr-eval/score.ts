// Eval only (see ../ocr.eval.ts). Truth file, readers, and how a read value is scored.
import { existsSync, readFileSync } from 'node:fs';
import { CATALOG_VERSION } from '../../postal/catalog';
import { checkAddress, type PostalFile } from '../../postal/check';
import { readAddressProof } from '../address-proof';
import { readIne } from '../ine';
import { readPolicy } from '../policy';
import { fold } from '../text';
import type { ReadFields, ReadValue } from '../types';
import { readVehicleDocument } from '../vehicle-document';

export type Reader = 'ine' | 'vehiculo' | 'poliza' | 'domicilio';

export interface Case {
  readonly name: string;
  readonly reader: Reader;
  readonly files: readonly string[];
  readonly expect: Readonly<Record<string, string>>;
}

/** ok: right and shown as read. wrong-leido, the worst: wrong but shown as read. */
export type Outcome = 'ok' | 'ok-revisar' | 'wrong-leido' | 'wrong-revisar' | 'missing';

const READERS: readonly string[] = ['ine', 'vehiculo', 'poliza', 'domicilio'];

function isCase(item: unknown): item is Case {
  if (typeof item !== 'object' || item === null) return false;
  if (!('name' in item && 'reader' in item && 'files' in item && 'expect' in item)) return false;
  return (
    typeof item.name === 'string' &&
    typeof item.reader === 'string' &&
    READERS.includes(item.reader) &&
    Array.isArray(item.files) &&
    typeof item.expect === 'object' &&
    item.expect !== null
  );
}

export function truthCases(raw: unknown): Case[] {
  const cases = typeof raw === 'object' && raw !== null && 'cases' in raw ? raw.cases : undefined;
  if (!Array.isArray(cases) || !cases.every(isCase))
    throw new Error('truth.json needs { "cases": [{ name, reader, files, expect }] }');
  return cases;
}

export function fields(reader: Reader, text: string, today: Date): ReadFields<string> {
  if (reader === 'ine') return readIne(text, today);
  if (reader === 'domicilio') return readAddressProof(text);
  if (reader === 'vehiculo') return readVehicleDocument(text);
  const policy = readPolicy(text);
  return { ...policy.person, ...policy.vehicle, ...policy.policy };
}

const POSTAL_DIR = new URL(`../../../../../public/cp/${CATALOG_VERSION}/`, import.meta.url);

/** The app's postal catalog check (postal/catalog.ts), reading the catalog files from disk. */
export function withCatalog(read: ReadFields<string>): ReadFields<string> {
  const code = read['postal_code']?.value;
  if (code === undefined) return read;
  const path = new URL(`${code.slice(0, 2)}.json`, POSTAL_DIR);
  const raw: unknown = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};
  const file: PostalFile =
    typeof raw === 'object' && raw !== null
      ? Object.fromEntries(
          Object.entries(raw).filter((entry): entry is [string, string[]] =>
            Array.isArray(entry[1]),
          ),
        )
      : {};
  return { ...read, ...checkAddress(read, file) };
}

export function outcome(expected: string, got: ReadValue | undefined): Outcome {
  if (got === undefined) return 'missing';
  const right = fold(got.value) === fold(expected);
  if (right) return got.status === 'leido' ? 'ok' : 'ok-revisar';
  return got.status === 'leido' ? 'wrong-leido' : 'wrong-revisar';
}

export type Tally = Record<Outcome, number>;

export const emptyTally = (): Tally => ({
  ok: 0,
  'ok-revisar': 0,
  'wrong-leido': 0,
  'wrong-revisar': 0,
  missing: 0,
});

export const total = (tally: Tally): number => Object.values(tally).reduce((a, b) => a + b, 0);

/** 95% Wilson range for k of n, as whole percents "a–b". */
export function range(k: number, n: number): string {
  if (n === 0) return '-';
  const z = 1.96;
  const p = k / n;
  const scale = 1 + (z * z) / n;
  const center = (p + (z * z) / (2 * n)) / scale;
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / scale;
  const pct = (value: number): string => String(Math.round(100 * value));
  return `${pct(Math.max(0, center - half))}–${pct(Math.min(1, center + half))}`;
}

export const percent = (k: number, n: number): string =>
  n === 0 ? '-' : `${String(Math.round((100 * k) / n))}%`;
