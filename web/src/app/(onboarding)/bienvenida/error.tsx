'use client';

import { useEffect } from 'react';
import type { JSX } from 'react';
import { Button, ErrorText, Narrow } from '@/components/ui';
import { logger } from '@/platform/logger';

export default function BienvenidaError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}): JSX.Element {
  useEffect(() => {
    logger.error('bienvenida_failed', { error });
  }, [error]);

  return (
    <Narrow fill={false}>
      <h1 className="text-2xl font-semibold">Algo salió mal</h1>
      <ErrorText>No pudimos completar este paso. Intenta de nuevo.</ErrorText>
      <Button
        onClick={() => {
          retry();
        }}
      >
        Intentar de nuevo
      </Button>
    </Narrow>
  );
}
