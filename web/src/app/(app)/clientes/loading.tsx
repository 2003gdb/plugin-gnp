import type { JSX } from 'react';
import { Spinner } from '@/components/ui';

export default function Loading(): JSX.Element {
  return <Spinner label="Cargando clientes" />;
}
