import type { JSX, ReactNode } from 'react';

import type { Tab } from '@/lib/crm/list-query';
interface PanelsProps {
  readonly active: Tab;
  readonly data: ReactNode;
  readonly quote: ReactNode;
  readonly finance?: ReactNode;
  readonly conversation: ReactNode;
  readonly cases: ReactNode;
}
/** Stable types, positions and keys keep editors, drafts and receipts alive between tabs. */
export function ContactPanels(props: PanelsProps): JSX.Element {
  const panels: readonly (readonly [Tab, ReactNode])[] = [
    ['datos', props.data],
    ['cotizacion', props.quote],
    ...(props.finance === undefined ? [] : [['finanzas', props.finance] as const]),
    ['conversacion', props.conversation],
    ['expedientes', props.cases],
  ];
  return (
    <>
      {panels.map(([tab, content]) => (
        <div
          key={tab}
          data-contact-panel={tab}
          hidden={props.active !== tab}
          inert={props.active !== tab}
        >
          {content}
        </div>
      ))}
    </>
  );
}
