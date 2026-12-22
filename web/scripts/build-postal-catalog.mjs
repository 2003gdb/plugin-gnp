// Rebuild public/cp/ from the official SEPOMEX download. See src/lib/crm/postal/SOURCE.md.
// Usage (from web/): node scripts/build-postal-catalog.mjs /path/to/CPdescarga.txt 2026-12-21
// The date names the folder (public/cp/<date>/): browsers keep each file for a year, so a new
// download goes in a new folder, and CATALOG_VERSION in src/lib/crm/postal/catalog.ts must match.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { argv, stdout } from 'node:process';
import { URL } from 'node:url';

const [, , path, version] = argv;
if (!path) throw new Error('Pass the path to CPdescarga.txt (SEPOMEX, txt format, all states).');
if (!/^\d{4}-\d{2}-\d{2}$/u.test(version ?? ''))
  throw new Error('Pass the download date as YYYY-MM-DD.');
// The download is Windows Latin-1 with a license line before the header.
const [, header, ...rows] = readFileSync(path, 'latin1').trim().split(/\r?\n/u);
if (!header?.startsWith('d_codigo|d_asenta|d_tipo_asenta|D_mnpio|d_estado|'))
  throw new Error('Unexpected header. Review the source before regenerating.');

/** prefix → postal code → [municipality, ...colonies] */
const shards = new Map();
for (const row of rows) {
  const [code, colony, , municipality] = row.split('|');
  if (!/^\d{5}$/u.test(code ?? '') || !colony || !municipality)
    throw new Error('Unexpected row. Review the source before regenerating.');
  const shard = shards.get(code.slice(0, 2)) ?? {};
  const entry = shard[code] ?? [municipality];
  if (!entry.includes(colony)) entry.push(colony);
  shard[code] = entry;
  shards.set(code.slice(0, 2), shard);
}

const root = new URL('../public/cp/', import.meta.url);
rmSync(root, { recursive: true, force: true });
const out = new URL(`${version}/`, root);
mkdirSync(out, { recursive: true });
let bytes = 0;
for (const [prefix, shard] of shards) {
  const json = JSON.stringify(shard);
  bytes += json.length;
  writeFileSync(new URL(`${prefix}.json`, out), json);
}
if (bytes > 5_000_000) throw new Error('Review the catalog size.');
stdout.write(`${String(shards.size)} files, ${String(bytes)} characters\n`);
