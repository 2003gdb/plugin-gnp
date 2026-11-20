import type { JSX } from 'react';
import { Narrow, Spinner } from '@/components/ui';

export default function Loading(): JSX.Element {
  return (
    <Narrow fill={false}>
      <Spinner />
    </Narrow>
  );
}
