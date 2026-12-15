// "Póliza" column of Por atender: insurer logo, ramo icon and the policy number (owner, 2026-12-14).
import type { JSX } from 'react';
import { formatPolicyNumber } from '@/lib/crm/policy-number';
import { InsurerMark } from '../insurer-badge';
import { LineIcon } from '../line-badge';
import type { QueueEntry } from './helpers';

// Name and policy share one grid so the header lines up with every row.
export const NAME_COLUMN = 'min-w-0 flex-1 md:w-[42%] md:flex-none';
export const POLICY_COLUMN = 'hidden min-w-[188px] flex-1 md:flex';

export function PolicyCell({ entry }: { readonly entry: QueueEntry }): JSX.Element {
  const { insurer, line, policyNumber } = entry.item;
  const number = policyNumber ?? null;
  return (
    <span
      className={`${POLICY_COLUMN} items-center gap-1.5 text-[12.5px] text-neutral-600 tabular-nums ${
        entry.status === 'atendido' ? 'opacity-60' : ''
      }`}
    >
      {number === null ? null : (
        <>
          {insurer === null || insurer === undefined ? null : <InsurerMark name={insurer} />}
          {line === null || line === undefined ? null : <LineIcon line={line} />}
          <span className="truncate">{formatPolicyNumber(number)}</span>
        </>
      )}
    </span>
  );
}
