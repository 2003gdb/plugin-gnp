import type { JSX, ReactNode } from 'react';

type ContactTab = 'datos' | 'cotizacion' | 'conversacion' | 'expedientes';
interface PanelsProps {
  readonly active: ContactTab;
  readonly data: ReactNode;
  readonly quote: ReactNode;
  readonly conversation: ReactNode;
  readonly cases: ReactNode;
}
/** Stable types, positions and keys keep editors, drafts and receipts alive between tabs. */
export function ContactPanels(props: PanelsProps): JSX.Element {
  const panels: readonly [ContactTab, ReactNode][] = [
    ['datos', props.data],
    ['cotizacion', props.quote],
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
