// Two documents that say the same thing confirm each other; two that disagree need the agent's eye.
// The preferred document's value is still the one shown (owner rule: the vehicle document or the proof
// of address wins); this only decides whether it is marked for review.
import { fold } from '@/lib/crm/document-extraction/text';
import { read, type ReadValue } from '@/lib/crm/document-extraction/types';

const plain = (value: string): string => fold(value).replace(/[\s.-]/gu, '');

/** Shortest RFC: 10 characters without the homoclave (the INE gives only those). */
const RFC_BASE = 10;

/** Same value, ignoring case, accents, spaces and dashes; an RFC also matches its own 10-char start. */
export function agrees(field: string, a: string, b: string): boolean {
  const [x, y] = [plain(a), plain(b)];
  if (x === y) return true;
  if (field !== 'rfc') return false;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  return short.length >= RFC_BASE && long.startsWith(short);
}

/** Some of these values say something different from the first one (they need alternatives). */
export const disagree = (field: string, values: readonly string[]): boolean =>
  values.some((value) => !agrees(field, values[0] ?? '', value));

/**
 * The value to show from documents in preference order. It is read when it was read for sure, or when
 * another document agrees; it goes to review when a document read for sure says something else.
 * An RFC takes its longest agreeing form (with homoclave).
 */
export function crossCheck(field: string, sources: readonly ReadValue[]): ReadValue | undefined {
  const [first, ...others] = sources;
  if (first === undefined) return undefined;
  const agreeing = others.filter((other) => agrees(field, first.value, other.value));
  const contested = others.some(
    (other) => other.status === 'leido' && !agrees(field, first.value, other.value),
  );
  const value =
    field === 'rfc'
      ? agreeing.reduce(
          (longest, next) =>
            plain(next.value).length > plain(longest).length ? next.value : longest,
          first.value,
        )
      : first.value;
  const sure = first.status === 'leido' || agreeing.length > 0;
  return read(value, sure && !contested);
}
