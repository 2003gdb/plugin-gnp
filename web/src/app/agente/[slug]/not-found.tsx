import type { JSX } from 'react';
import { LinkButton, Narrow } from '@/components/ui';

export default function AgentPageNotFound(): JSX.Element {
  return (
    <Narrow>
      <h1 className="text-2xl font-semibold">No encontramos esta página</h1>
      <p className="text-neutral-600">Revisa que el enlace esté completo.</p>
      <LinkButton href="/" variant="secondary">
        Ir al inicio
      </LinkButton>
    </Narrow>
  );
}
