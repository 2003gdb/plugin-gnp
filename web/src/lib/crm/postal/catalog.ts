// Browser only: loads the SEPOMEX catalog file for a postal code from /cp (built by
// scripts/build-postal-catalog.mjs) and checks an address read from a document against it (check.ts).
// Nothing leaves the device: the file is the same static file for every postal code with its prefix.
import type { PersonField, ReadFields } from '../document-extraction/types';
import { checkAddress, type PostalFile } from './check';

/** Download date of the catalog: its folder under /cp (see scripts/build-postal-catalog.mjs). */
export const CATALOG_VERSION = '2026-12-21';

const files = new Map<string, Promise<PostalFile | undefined>>();

function isPostalFile(value: unknown): value is PostalFile {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  return Object.values(value).every(
    (entry) => Array.isArray(entry) && entry.every((item) => typeof item === 'string'),
  );
}

async function load(prefix: string): Promise<PostalFile | undefined> {
  const response = await fetch(`/cp/${CATALOG_VERSION}/${prefix}.json`);
  // No file: no postal code starts with these digits.
  if (response.status === 404) return {};
  if (!response.ok) return undefined;
  const body: unknown = await response.json();
  return isPostalFile(body) ? body : undefined;
}

/** The catalog file holding this postal code; undefined when it could not be loaded. */
export function postalFile(code: string): Promise<PostalFile | undefined> {
  const prefix = code.slice(0, 2);
  if (!/^\d{2}$/u.test(prefix)) return Promise.resolve(undefined);
  const known = files.get(prefix);
  if (known !== undefined) return known;
  const loading = load(prefix).catch(() => undefined);
  files.set(prefix, loading);
  // A failed load is not kept: the next document tries again.
  void loading.then((file) => {
    if (file === undefined) files.delete(prefix);
  });
  return loading;
}

type Fields = ReadFields<PersonField>;

/** The address checked against the catalog, or undefined when there is nothing to check. */
export async function checkedAddress(person: Fields | undefined): Promise<Fields | undefined> {
  const code = person?.postal_code?.value;
  if (person === undefined || code === undefined) return undefined;
  const file = await postalFile(code);
  return file === undefined ? undefined : checkAddress(person, file);
}
