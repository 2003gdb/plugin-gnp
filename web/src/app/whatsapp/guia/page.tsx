import type { JSX } from 'react';
import { MetaGuide } from '@/components/onboarding/meta-guide';
import { Narrow } from '@/components/ui';
import { requireAgent } from '@/lib/auth';
import { appUrl } from '@/lib/env';
import { guideValues } from '@/lib/onboarding/meta-guide';

/** The Facebook screens and what to put in each field: a page to come back to when in doubt. */
export default async function WhatsappGuiaPage(): Promise<JSX.Element> {
  const agent = await requireAgent();
  return (
    <Narrow fill={false}>
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold">Qué poner en Facebook</h1>
        <p className="text-base text-neutral-600">
          Así se ven las pantallas al conectar tu WhatsApp, y qué escribir en cada dato.
        </p>
      </div>
      <MetaGuide values={guideValues(agent, appUrl())} />
    </Narrow>
  );
}
