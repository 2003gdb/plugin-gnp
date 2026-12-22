// The same photo read several ways (straightened, as taken, black and white…) gives several readings.
// Each field takes the value most readings agree on. A value only one reading found, or one that the
// readings disagree on, goes to review, unless its own check digit already proves it (CURP, VIN).
import { fold } from './text';
import { read, type ReadFields, type ReadValue } from './types';

/** Fields whose reader only says `leido` when a check digit passed: one reading is enough. */
const CHECKED: ReadonlySet<string> = new Set(['curp', 'vin']);

const same = (value: string): string => fold(value).replace(/[\s-]/gu, '');

interface Group {
  readonly value: string;
  count: number;
  sure: boolean;
  readonly first: number;
}

function groups(values: readonly (ReadValue | undefined)[]): Group[] {
  const byValue = new Map<string, Group>();
  for (const [index, reading] of values.entries()) {
    if (reading === undefined) continue;
    const key = same(reading.value);
    const group = byValue.get(key) ?? { value: reading.value, count: 0, sure: false, first: index };
    group.count += 1;
    group.sure ||= reading.status === 'leido';
    byValue.set(key, group);
  }
  return [...byValue.values()];
}

/** Sort order from a list of comparisons: the first one that is not a tie. */
const firstDifference = (comparisons: readonly number[]): number =>
  comparisons.find((value) => value !== 0) ?? 0;

function decide(key: string, values: readonly (ReadValue | undefined)[]): ReadValue | undefined {
  const found = groups(values);
  const checked = CHECKED.has(key);
  const ranked = found.sort((a, b) =>
    firstDifference([
      checked ? Number(b.sure) - Number(a.sure) : 0,
      b.count - a.count,
      Number(b.sure) - Number(a.sure),
      a.first - b.first,
    ]),
  );
  const [winner, ...others] = ranked;
  if (winner === undefined) return undefined;
  const contested = others.some((group) => group.sure);
  const unstable = !checked && winner.count < values.length;
  return read(winner.value, winner.sure && !contested && !unstable);
}

/**
 * One reading per way of reading the same document(s), for the given fields; a single reading comes
 * back unchanged.
 */
export function vote<K extends string>(
  readings: readonly ReadFields<K>[],
  keys: readonly K[],
): ReadFields<K> {
  const [only] = readings;
  if (readings.length === 1 && only !== undefined) return only;
  const out: ReadFields<K> = {};
  for (const key of keys) {
    const decided = decide(
      key,
      readings.map((reading) => reading[key]),
    );
    if (decided !== undefined) out[key] = decided;
  }
  return out;
}
