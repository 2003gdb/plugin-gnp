'use client';

import { useFormStatus } from 'react-dom';
import type { JSX, ReactNode } from 'react';
import { Button } from '@/components/ui';

/** Submit button that disables itself and shows a label while its form is sending. */
export function SubmitButton({
  children,
  pendingLabel,
}: {
  children: ReactNode;
  pendingLabel: string;
}): JSX.Element {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending} aria-busy={pending}>
      {pending ? pendingLabel : children}
    </Button>
  );
}
