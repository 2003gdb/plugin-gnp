import Link from 'next/link';
import type { JSX } from 'react';
import { CopyLink } from '@/components/crm/copy-link';
import { guideScreens } from '@/lib/onboarding/meta-guide';
import type { GuideField, GuideScreen, GuideValues } from '@/lib/onboarding/meta-guide';

/**
 * The Facebook connection window, one screen at a time, drawn plainly (not Facebook's real look),
 * with what to put in each field. Used as a step of the onboarding and as a page to come back to.
 */
export function MetaGuide({ values }: { values: GuideValues }): JSX.Element {
  return (
    <div className="space-y-6">
      <p className="text-sm text-neutral-600">
        En cada pantalla, el recuadro de color es lo que tienes que poner. Los que tienen un
        portapapeles se copian con un toque. Facebook cambia sus textos de vez en cuando: si algo no
        se ve igual, busca el campo parecido.
      </p>

      <ol className="space-y-8">
        {guideScreens(values).map((screen, index) => (
          <GuideStep key={screen.id} number={index + 1} screen={screen} />
        ))}
      </ol>

      <Link
        href="/whatsapp/ayuda"
        className="inline-block text-sm text-neutral-600 underline hover:text-neutral-900"
      >
        ¿Facebook no aceptó tu número?
      </Link>
    </div>
  );
}

function GuideStep({ number, screen }: { number: number; screen: GuideScreen }): JSX.Element {
  return (
    <li className="space-y-3">
      <div className="space-y-1">
        <h3 className="text-base font-semibold">
          <span className="mr-2 text-neutral-400">{number}</span>
          {screen.title}
        </h3>
        {screen.onlyIf === undefined ? null : (
          <p className="text-sm text-neutral-500">{screen.onlyIf}</p>
        )}
      </div>
      <div className="space-y-4 rounded-2xl border border-neutral-300 bg-white p-4 shadow-sm">
        {screen.fields.map((field) => (
          <GuideFieldRow key={field.label} field={field} />
        ))}
        {screen.tip === undefined ? null : <p className="text-sm text-neutral-700">{screen.tip}</p>}
        <span className="block rounded-lg bg-neutral-900 px-4 py-2 text-center text-sm font-medium text-white">
          {screen.button}
        </span>
      </div>
    </li>
  );
}

function GuideFieldRow({ field }: { field: GuideField }): JSX.Element {
  return (
    <div className="space-y-1">
      <p className="text-xs text-neutral-500">{field.label}</p>
      {field.copy === undefined ? (
        <p className="rounded-lg border border-amber-400 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-950">
          {field.value}
        </p>
      ) : (
        <CopyLink url={field.copy} label={`Copiar ${field.label}`} tone="highlight" />
      )}
      {field.note === undefined ? null : <p className="text-sm text-neutral-600">{field.note}</p>}
    </div>
  );
}
