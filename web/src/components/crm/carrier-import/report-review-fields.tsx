import type { JSX } from 'react';
import type { ReviewDecision, ReviewItem } from './use-upload-flow';

export function ReportReviewFields({
  item,
  onChange,
}: {
  readonly item: ReviewItem;
  readonly onChange: (id: number, decision: ReviewDecision) => void;
}): JSX.Element | null {
  const { id, inspection } = item;
  if (item.blocked || inspection?.guardrails.includes('filtered_subset_suspected') !== true)
    return null;
  return (
    <label className="mt-2 flex w-fit items-start gap-2 text-xs leading-relaxed text-neutral-800">
      <input
        type="checkbox"
        className="mt-0.5 size-4 shrink-0 accent-neutral-900"
        checked={item.confirmedSubset === true}
        onChange={(event) => {
          onChange(id, { confirmedSubset: event.currentTarget.checked });
        }}
      />
      Confirmo que el archivo contiene el reporte completo.
    </label>
  );
}
