'use client';

// A titled group of fields with its line icon: the same block in the policy details and in the
// new client / new policy review.
import { useId, type JSX, type ReactNode } from 'react';

export const FIELD_GRID = 'grid grid-cols-1 gap-x-4 gap-y-2.5 @min-[28rem]:grid-cols-2';

export function FormSection({
  title,
  Icon,
  children,
}: {
  title: string;
  Icon: () => JSX.Element;
  children: ReactNode;
}): JSX.Element {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className="border-t border-neutral-200/70 py-4 first:border-t-0"
    >
      <h4
        id={headingId}
        className="mb-2.5 flex items-center gap-2 text-sm font-semibold text-neutral-900"
      >
        <span className="text-neutral-500">
          <Icon />
        </span>
        {title}
      </h4>
      {children}
    </section>
  );
}
