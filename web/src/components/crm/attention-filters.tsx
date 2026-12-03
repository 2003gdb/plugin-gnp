import { FilterLink } from './filter-navigation';
import type { JSX } from 'react';
import { REASON_LABEL, REASONS, type Reason } from '@/lib/crm/attention-reasons';
import { ATTENTION_QUERY, listHref, type AttentionFilter } from '@/lib/crm/list-query';

// Above the "Por atender" list: all of them, or one reason at a time, each with its count.
export function AttentionFilters({
  active,
  counts,
  path,
}: {
  active: AttentionFilter;
  counts: Readonly<Record<Reason, number>>;
  path: string;
}): JSX.Element {
  const items: readonly (readonly [AttentionFilter, string, number])[] = [
    ['todas', 'Todas', REASONS.reduce((sum, r) => sum + counts[r], 0)],
    ...REASONS.map((r) => [r, REASON_LABEL[r], counts[r]] as const),
  ];
  return (
    <nav aria-label="Por atender" className="flex gap-1.5 border-b border-neutral-200/80 px-5 py-2">
      {items.map(([value, label, count]) => (
        <FilterLink
          key={value}
          href={listHref({ ...ATTENTION_QUERY, attention: value }, { path })}
          aria-current={active === value ? 'page' : undefined}
          className={`press flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[13px] ${
            active === value
              ? 'bg-neutral-900 font-medium text-white'
              : 'text-neutral-600 hover:bg-neutral-100'
          }`}
        >
          {label}
          <span className="tabular-nums opacity-70">{count}</span>
        </FilterLink>
      ))}
    </nav>
  );
}
