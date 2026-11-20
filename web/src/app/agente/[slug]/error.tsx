'use client';

import { useEffect } from 'react';
import type { JSX } from 'react';
import { Button, ErrorText, Narrow } from '@/components/ui';
import { logger } from '@/platform/logger';

export default function AgentPageError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}): JSX.Element {
  useEffect(() => {
    logger.error('agent_public_page_failed', { error });
  }, [error]);

  return (
    <Narrow>
      <h1 className="text-2xl font-semibold">Algo salió mal</h1>
      <ErrorText>No pudimos abrir esta página. Intenta de nuevo.</ErrorText>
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
