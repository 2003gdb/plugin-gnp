// Eval only (see ../ocr.eval.ts). Scores every mix of passes on every copy and writes the report.
import { vote } from '../vote';
import { adaptive, rereadShare, RULES } from './adaptive';
import { PASSES, type Pass, type Readings } from './passes';
import {
  emptyTally,
  fields,
  outcome,
  percent,
  range,
  total,
  type Case,
  type Outcome,
  type Tally,
  withCatalog,
} from './score';

/** One case read from one copy of its photos: readings per file, in the case's file order. */
export interface Sample {
  readonly item: Case;
  readonly copy: string;
  readonly label: string;
  readonly files: readonly Readings[];
}

interface Miss {
  readonly where: string;
  readonly field: string;
  readonly got: string;
}

interface Score {
  readonly mix: string;
  readonly tally: Tally;
  readonly byField: Map<string, Tally>;
  readonly wrongAsRead: Miss[];
  /** Mean OCR seconds per photo. */
  readonly seconds: number;
}

/** Every mix of passes: each one alone, then every pair, trio… */
export function mixes(): Pass[][] {
  return Array.from({ length: 2 ** PASSES.length - 1 }, (_, bits) =>
    PASSES.filter((_, at) => ((bits + 1) & (1 << at)) !== 0),
  ).sort((a, b) => a.length - b.length);
}

function sampleFields(sample: Sample, mix: readonly Pass[], today: Date) {
  const present = mix.filter((pass) => sample.files.some((file) => file[pass] !== undefined));
  const used: readonly Pass[] = present.length === 0 ? ['recta'] : present;
  const keys = Object.keys(sample.item.expect);
  const readings = used.map((pass) => {
    const text = sample.files.map((file) => (file[pass] ?? file.recta)?.text ?? '').join('\n');
    return fields(sample.item.reader, text, today);
  });
  const seconds = sample.files.map((file) =>
    used.reduce((sum, pass) => sum + (file[pass]?.ms ?? 0), 0),
  );
  return { read: withCatalog(vote(readings, keys)), seconds };
}

export function score(samples: readonly Sample[], mix: readonly Pass[], today: Date): Score {
  const tally = emptyTally();
  const byField = new Map<string, Tally>();
  const wrongAsRead: Miss[] = [];
  const times: number[] = [];
  for (const sample of samples) {
    const { read, seconds } = sampleFields(sample, mix, today);
    times.push(...seconds);
    for (const [field, want] of Object.entries(sample.item.expect)) {
      const got = read[field];
      const result: Outcome = outcome(want, got);
      tally[result] += 1;
      const key = `${sample.item.reader}.${field}`;
      const own = byField.get(key) ?? emptyTally();
      own[result] += 1;
      byField.set(key, own);
      if (result === 'wrong-leido')
        wrongAsRead.push({
          where: `${sample.item.name} ${sample.label}`,
          field,
          got: got?.value ?? '',
        });
    }
  }
  const mean = times.reduce((a, b) => a + b, 0) / Math.max(times.length, 1) / 1000;
  return { mix: mix.join('+'), tally, byField, wrongAsRead, seconds: mean };
}

/** Best first: most values right and shown as read; then fewest wrong values shown as read. */
const better = (a: Score, b: Score): number =>
  b.tally.ok - a.tally.ok !== 0
    ? b.tally.ok - a.tally.ok
    : a.tally['wrong-leido'] - b.tally['wrong-leido'];

function mixRow(s: Score): string {
  const n = total(s.tally);
  const right = s.tally.ok + s.tally['ok-revisar'];
  const bad = s.tally['wrong-leido'];
  return [
    s.mix.padEnd(40),
    `${percent(s.tally.ok, n)} (${range(s.tally.ok, n)})`.padEnd(15),
    `${percent(right, n)} (${range(right, n)})`.padEnd(15),
    `${String(bad)} = ${percent(bad, n)} (${range(bad, n)})`.padEnd(18),
    percent(s.tally.missing, n).padEnd(8),
    `${s.seconds.toFixed(1)} s`,
  ].join(' ');
}

function fieldRows(base: Score, best: Score): string[] {
  const row = (tally: Tally | undefined): string => {
    if (tally === undefined) return '-';
    const n = total(tally);
    return `${percent(tally.ok, n)} / ${percent(tally.ok + tally['ok-revisar'], n)} / ${String(tally['wrong-leido'])}`;
  };
  return [...base.byField.keys()].map(
    (key) =>
      `${key.padEnd(28)} ${row(base.byField.get(key)).padEnd(20)} ${row(best.byField.get(key))}`,
  );
}

const HEADER = `${'mix'.padEnd(40)} ${'ok'.padEnd(15)} ${'right (any)'.padEnd(15)} ${'WRONG AS READ'.padEnd(18)} ${'missing'.padEnd(8)} OCR/photo`;

/** The second read (sauvola) only for photos whose first read is not enough, per rule (adaptive.ts). */
function adaptiveRows(samples: readonly Sample[], today: Date): string[] {
  const both: Pass[] = ['recta', 'sauvola'];
  const rows: string[] = [
    mixRow(score(samples, ['recta'], today)),
    mixRow(score(samples, both, today)),
  ];
  const misses: string[] = [];
  for (const [name, enough] of Object.entries(RULES)) {
    const after = adaptive(samples, enough, today);
    const share = `${String(Math.round(100 * rereadShare(samples, after)))}%`;
    const result = { ...score(after, both, today), mix: `2nd read unless ${name} (${share})` };
    rows.push(mixRow(result));
    misses.push(...result.wrongAsRead.map((m) => `  ${name}: ${m.where}: ${m.field} = "${m.got}"`));
  }
  return [
    'second read only when the first is not enough (share of photos reread):',
    HEADER,
    ...rows,
    'WRONG AS READ under these rules:',
    ...misses,
  ];
}

export function report(samples: readonly Sample[], today: Date): string {
  const scores = mixes()
    .map((mix) => score(samples, mix, today))
    .sort(better);
  const base = scores.find((s) => s.mix === 'recta');
  const [best] = scores;
  if (base === undefined || best === undefined) return 'no samples';
  const n = total(base.tally);
  const misses = (s: Score): string[] =>
    s.wrongAsRead.map((m) => `  ${m.where}: ${m.field} = "${m.got}"`);
  return [
    `${String(samples.length)} case readings, ${String(n)} fields per mix. Ranges are 95% (Wilson);`,
    'fields of one photo are not independent, so the real ranges are wider.',
    '',
    HEADER,
    ...scores.map(mixRow),
    '',
    ...adaptiveRows(samples, today),
    '',
    'original photos only:',
    ...adaptiveRows(
      samples.filter((s) => s.copy === 'original'),
      today,
    ),
    '',
    `per field: ok / right (any) / wrong as read — ${'recta'.padEnd(10)} vs best (${best.mix})`,
    ...fieldRows(base, best),
    '',
    'WRONG AS READ, recta:',
    ...misses(base),
    `WRONG AS READ, best (${best.mix}):`,
    ...misses(best),
  ].join('\n');
}
