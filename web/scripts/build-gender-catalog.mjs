// Rebuild from the original public CSV. See src/lib/crm/gender/SOURCE.md.
import { Buffer } from 'node:buffer';
import { readFileSync, writeFileSync } from 'node:fs';
import { argv } from 'node:process';
import { URL } from 'node:url';
import { meetsThreshold, normalizeGivenName } from '../src/lib/crm/gender/rules.ts';

const csvPath = argv[2];
if (!csvPath) throw new Error('Pass the path to the complete Registro Civil CSV.');
const [header, ...rows] = readFileSync(csvPath, 'utf8').trim().split(/\r?\n/u);
if (header !== 'fecha,anio,sexo,nombre,personas') throw new Error('Unexpected CSV header.');
const counts = new Map();
for (const row of rows) {
  const match = /^\d{4}-\d{2}-\d{2},\d{4},(Hombre|Mujer|NA),([A-Z]+),(\d+)$/u.exec(row);
  if (!match) throw new Error('Unexpected CSV row. Review the source before regenerating.');
  const [, sex, rawName, people] = match;
  const name = normalizeGivenName(rawName);
  if (name === null) continue;
  const stats = counts.get(name) ?? { Mujer: 0, Hombre: 0, NA: 0 };
  stats[sex] += Number(people);
  counts.set(name, stats);
}

const groups = { femenino: [], masculino: [], pending: [] };
for (const [name, { Mujer, Hombre, NA }] of counts) {
  const total = Mujer + Hombre + NA;
  const reliable = meetsThreshold(Math.max(Mujer, Hombre) / total, total);
  const group = reliable ? (Mujer > Hombre ? 'femenino' : 'masculino') : 'pending';
  groups[group].push(name);
}
const compact = Object.fromEntries(
  Object.entries(groups).map(([group, names]) => [group, names.sort().join(' ')]),
);
const result = JSON.stringify(compact, null, 2) + '\n';
if (Buffer.byteLength(result) > 110_000) throw new Error('Review the catalog bundle size.');
writeFileSync(new URL('../src/lib/crm/gender/cdmx.json', import.meta.url), result);
