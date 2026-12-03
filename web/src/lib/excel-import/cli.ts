/* eslint-disable no-console, n/no-process-env -- operator CLI: prints counts only and reads its
   credentials from the --env-file Node is started with. Names never reach the terminal. */
// Import an agent's Excel into public.contacts. Names and notes go only to --out (private).
//   node --env-file=<env> src/lib/excel-import/cli.ts <analyze|apply|verify|rollback> \
//     --file <xlsx> --agent <agent uuid> --out <private dir> [--confirm]
// apply and rollback without --confirm are dry runs. Env: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY.
import { createHash } from 'node:crypto';
import { chmodSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import ExcelJS from 'exceljs';
import type { Database } from '../../types/database.ts';
import { contactRow, type ContactInsert } from './build.ts';
import { planImport, type ImportPlan } from './plan.ts';

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    file: { type: 'string' },
    agent: { type: 'string' },
    out: { type: 'string' },
    confirm: { type: 'boolean', default: false },
  },
});
const command = positionals[0] ?? '';
const file = values.file ?? '';
const agent = values.agent ?? '';
const out = values.out ?? '';
if (file === '' || agent === '' || out === '') {
  throw new Error(
    'usage: cli.ts <analyze|apply|verify|rollback> --file <xlsx> --agent <uuid> --out <dir>',
  );
}
const sha = createHash('sha256').update(readFileSync(file)).digest('hex');
const batch = `excel-${sha.slice(0, 12)}`;
const today = new Date().toISOString().slice(0, 10);

// Created on first use: analyze works offline, without credentials.
let client: SupabaseClient<Database> | undefined;
function db(): SupabaseClient<Database> {
  client ??= createClient<Database>(
    process.env['NEXT_PUBLIC_SUPABASE_URL'] ?? '',
    process.env['SUPABASE_SECRET_KEY'] ?? '',
    { auth: { persistSession: false } },
  );
  return client;
}

function writePrivate(name: string, text: string): void {
  const path = join(out, name);
  writeFileSync(path, text, { mode: 0o600 });
  chmodSync(path, 0o600);
}

async function readWorkbook(): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  return wb;
}

/** The plan against what the agent already has. `ownBatch` = false leaves this batch out of "taken". */
async function planFor(
  ownBatch: boolean,
): Promise<{ plan: ImportPlan; existingKeys: Set<string | null> }> {
  const { error: agentError } = await db().from('agents').select('id').eq('id', agent).single();
  if (agentError !== null) throw new Error('agent not found');
  const { data: rows, error } = await db()
    .from('contacts')
    .select('wa_id, key:data->_import->>key, batch:data->_import->>batch')
    .eq('agent_id', agent);
  if (error !== null) throw new Error(`could not read contacts: ${error.message}`);
  const others = ownBatch ? rows : rows.filter((r) => r.batch !== batch);
  const taken = new Set(others.flatMap((r) => (r.wa_id === null ? [] : [r.wa_id])));
  // Rows without _import give null keys; a null never matches a draft's key.
  const existingKeys = new Set<string | null>(rows.map((r) => r.key));
  const plan = planImport(await readWorkbook(), { batch, fileSha256: sha, today }, taken);
  return { plan, existingKeys };
}

function review(p: ImportPlan): string {
  const flagged = p.drafts.filter((d) => d.notes.length > 0);
  const lines = [
    `# Revisar después de importar (${String(flagged.length)} clientes)`,
    '',
    `Lote ${batch} · confidencial`,
    '',
  ];
  for (const d of flagged) {
    lines.push(
      `## ${d.name !== '' ? d.name : '(sin nombre)'}`,
      ...d.notes.map((n) => `- ${n}`),
      '',
    );
  }
  return lines.join('\n');
}

async function analyze(): Promise<void> {
  const p = planImport(await readWorkbook(), { batch, fileSha256: sha, today }, new Set());
  writePrivate('revision.md', review(p));
  console.log(JSON.stringify({ batch, ...p.counts }));
}

async function apply(): Promise<void> {
  const { plan: p, existingKeys } = await planFor(true);
  // A row with no name is not a person: the portfolio import keeps it as a policy without contratante.
  const people = p.drafts.filter((d) => d.name !== '');
  const fresh = people.filter((d) => !existingKeys.has(d.importKey));
  const skipped = people.length - fresh.length;
  console.log(
    JSON.stringify({ batch, ...p.counts, alreadyImported: skipped, toInsert: fresh.length }),
  );
  writePrivate('revision.md', review(p));
  if (!values.confirm || fresh.length === 0) {
    console.log(values.confirm ? 'nothing to insert' : 'dry run: add --confirm to write');
    return;
  }
  // One request is one transaction in PostgREST: every row goes in, or none does.
  const rows: ContactInsert[] = fresh.map((d) => contactRow(d, agent));
  const { data, error } = await db().from('contacts').insert(rows).select('id');
  if (error !== null) throw new Error(`insert failed, nothing written: ${error.message}`);
  console.log(JSON.stringify({ inserted: data.length }));
}

const FIELDS = [
  'name',
  'wa_id',
  'rfc',
  'vin',
  'plates',
  'policy_number',
  'policy_start_on',
  'coverage',
  'client_type',
  'lines',
  'insurers',
  'data',
] as const;

/** Stable text of the compared fields; jsonb does not keep key order, so keys are sorted. */
function canon(row: Partial<Record<(typeof FIELDS)[number], unknown>>): string {
  const picked = Object.fromEntries(FIELDS.map((f) => [f, row[f] ?? null]));
  return JSON.stringify(picked, (_k, x: unknown) =>
    x !== null && typeof x === 'object' && !Array.isArray(x)
      ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.localeCompare(b)))
      : x,
  );
}

async function verify(): Promise<void> {
  const { plan: p } = await planFor(false);
  const { data, error } = await db()
    .from('contacts')
    .select(
      'name, wa_id, rfc, vin, plates, policy_number, policy_start_on, coverage, client_type, lines, insurers, data, key:data->_import->>key',
    )
    .eq('agent_id', agent)
    .eq('data->_import->>batch', batch);
  if (error !== null) throw new Error(error.message);
  const stored = new Map(data.map((r) => [r.key, r]));
  const people = p.drafts.filter((d) => d.name !== '');
  const differences = people.filter((d) => {
    const got = stored.get(d.importKey);
    return got === undefined || canon(got) !== canon(contactRow(d, agent));
  }).length;
  console.log(JSON.stringify({ batch, expected: people.length, stored: data.length, differences }));
}

async function rollback(): Promise<void> {
  const { data, error } = await db()
    .from('contacts')
    .select('id, created_at, updated_at, messages(count)')
    .eq('agent_id', agent)
    .eq('data->_import->>batch', batch);
  if (error !== null) throw new Error(error.message);
  // Only rows nobody touched since the import: same timestamps and no messages.
  const untouched = data.filter(
    (r) => r.created_at === r.updated_at && (r.messages[0]?.count ?? 0) === 0,
  );
  console.log(JSON.stringify({ batch, inBatch: data.length, untouched: untouched.length }));
  if (!values.confirm || untouched.length === 0) {
    console.log('dry run: add --confirm to delete');
    return;
  }
  const ids = untouched.map((r) => r.id);
  const { error: delError } = await db().from('contacts').delete().in('id', ids);
  if (delError !== null) throw new Error(delError.message);
  console.log(JSON.stringify({ deleted: ids.length }));
}

const commands: Record<string, () => Promise<void>> = { analyze, apply, verify, rollback };
const run = commands[command];
if (run === undefined) throw new Error(`unknown command ${command}`);
await run();
/* eslint-enable no-console, n/no-process-env -- end of the operator CLI */
