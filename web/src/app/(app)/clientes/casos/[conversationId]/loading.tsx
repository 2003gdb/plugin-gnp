import type { JSX } from 'react';
import { Spinner } from '@/components/ui';

export default function LoadingCase(): JSX.Element {
  return <Spinner label="Consultando el expediente del motor" />;
}
