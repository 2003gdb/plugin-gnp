'use client';

import type { JSX } from 'react';
import { Button } from '@/components/ui';

export default function CaseError({ reset }: { readonly reset: () => void }): JSX.Element {
  return (
    <div role="alert" className="space-y-3">
      <p>
        No se pudo consultar el expediente. Si enviaste un cambio, consulta su estado antes de
        repetirlo.
      </p>
      <Button onClick={reset}>Volver a consultar</Button>
    </div>
  );
}
