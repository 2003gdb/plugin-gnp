/* eslint-disable no-console, n/no-process-env -- operator CLI: prints counts only and reads its
   credentials from the --env-file Node is started with. Names never reach the terminal. */
// Completes an agent's imported clients with people, cars and policies, from the same Excel.
//   node --env-file=<env> src/lib/excel-import/portfolio-cli.ts <analyze|apply|verify|rollback> \
//     --file <xlsx> --agent <agent uuid> [--confirm]
// apply without --confirm is a rehearsal in production: public.import_portfolio does everything and then
// undoes it. rollback without --confirm only shows what it would undo.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import ExcelJS from 'exceljs';
import type { Database } from '../../types/database.ts';
import { planImport } from './plan.ts';
import { buildPortfolio, type PortfolioPayload } from './portfolio.ts';
import { parseSheet } from './sheet.ts';

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    file: { type: 'string' },
    agent: { type: 'string' },
    confirm: { type: 'boolean', default: false },
  },
});
const command = positionals[0] ?? '';
const file = values.file ?? '';
const agent = values.agent ?? '';
if (file === '' || agent === '') {
  throw new Error(
    'usage: portfolio-cli.ts <analyze|apply|verify|rollback> --file <xlsx> --agent <uuid>',
  );
}
const sha = createHash('sha256').update(readFileSync(file)).digest('hex');
const contactsBatch = `excel-${sha.slice(0, 12)}`;
const batch = `portfolio-${sha.slice(0, 12)}`;
const today = new Date().toISOString().slice(0, 10);

let client: SupabaseClient<Database> | undefined;
function db(): SupabaseClient<Database> {
  client ??= createClient<Database>(
    process.env['NEXT_PUBLIC_SUPABASE_URL'] ?? '',
    process.env['SUPABASE_SECRET_KEY'] ?? '',
    { auth: { persistSession: false } },
  );
  return client;
}

/** WhatsApp ids the agent already had before this Excel, as the contacts importer saw them. */
async function takenPhones(): Promise<Set<string>> {
  const { data, error } = await db()
    .from('contacts')
    .select('wa_id, batch:data->_import->>batch')
    .eq('agent_id', agent);
  if (error !== null) throw new Error(`could not read contacts: ${error.message}`);
  return new Set(
    data.flatMap((r) => (r.batch === contactsBatch || r.wa_id === null ? [] : [r.wa_id])),
  );
}

async function build(taken: Set<string>): Promise<ReturnType<typeof buildPortfolio>> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  const rows = wb.worksheets.flatMap((ws) => parseSheet(ws).records);
  const plan = planImport(wb, { batch: contactsBatch, fileSha256: sha, today }, taken);
  return buildPortfolio(rows, plan.drafts, { batch, contactsBatch, today });
}

function summary(p: PortfolioPayload): Record<string, number> {
  return {
    people: p.people.length,
    new_people: p.new_people.length,
    groups: p.groups.length,
    removed_contacts: p.drop_contacts.length,
    vehicles: p.vehicles.length,
    policies: p.policies.length,
    policy_people: p.policies.reduce((n, x) => n + x.people.length, 0),
  };
}

async function analyze(): Promise<void> {
  const { payload, counts } = await build(new Set());
  console.log(
    JSON.stringify({
      batch,
      ...summary(payload),
      ...counts,
      payloadBytes: JSON.stringify(payload).length,
    }),
  );
}

async function apply(): Promise<void> {
  const { payload, counts } = await build(await takenPhones());
  console.log(JSON.stringify({ batch, expected: summary(payload), ...counts }));
  const { data, error } = await db().rpc('import_portfolio', {
    p_agent: agent,
    p_payload: payload,
    p_dry_run: !values.confirm,
  });
  if (error !== null) {
    const dry = /^DRY RUN OK (.*)$/u.exec(error.message);
    if (dry !== null && !values.confirm) {
      console.log(`rehearsal in production OK, nothing written: ${dry[1] ?? ''}`);
      return;
    }
    throw new Error(`import failed, nothing written: ${error.message}`);
  }
  console.log(JSON.stringify({ written: data }));
}

async function verify(): Promise<void> {
  const { payload } = await build(await takenPhones());
  const { data: rows, error } = await db()
    .from('policies')
    .select(
      'ref:source->>ref, insurer, policy_number, start_on, end_on, total_premium, vehicle_id, review_notes, extra',
    )
    .eq('agent_id', agent)
    .eq('source->>batch', batch);
  if (error !== null) throw new Error(error.message);
  const stored = new Map(rows.map((r) => [r.ref, r]));
  const differences = payload.policies.filter((p) => {
    const got = stored.get(p.ref);
    if (got === undefined) return true;
    const want = p.fields;
    return (
      got.insurer !== want['insurer'] ||
      got.policy_number !== want['policy_number'] ||
      got.start_on !== want['start_on'] ||
      got.end_on !== want['end_on'] ||
      got.total_premium !== want['total_premium'] ||
      JSON.stringify(got.review_notes) !== JSON.stringify(want['review_notes']) ||
      JSON.stringify(Object.keys(got.extra).sort()) !==
        JSON.stringify(Object.keys(want['extra'] ?? {}).sort())
    );
  }).length;
  const { data: b } = await db()
    .from('import_batches')
    .select('counts')
    .eq('batch', batch)
    .maybeSingle();
  console.log(
    JSON.stringify({
      batch,
      expected: summary(payload),
      recorded: b?.counts ?? null,
      stored: rows.length,
      differences,
    }),
  );
}

async function rollback(): Promise<void> {
  const { data: b, error } = await db()
    .from('import_batches')
    .select('counts')
    .eq('batch', batch)
    .maybeSingle();
  if (error !== null) throw new Error(error.message);
  console.log(JSON.stringify({ batch, recorded: b?.counts ?? null }));
  if (!values.confirm || b === null) {
    console.log('dry run: add --confirm to undo');
    return;
  }
  const { data, error: rbError } = await db().rpc('rollback_portfolio', {
    p_agent: agent,
    p_batch: batch,
  });
  if (rbError !== null) throw new Error(`rollback failed, nothing undone: ${rbError.message}`);
  console.log(JSON.stringify({ undone: data }));
}

const commands: Record<string, () => Promise<void>> = { analyze, apply, verify, rollback };
const run = commands[command];
if (run === undefined) throw new Error(`unknown command ${command}`);
await run();
/* eslint-enable no-console, n/no-process-env -- end of the operator CLI */
