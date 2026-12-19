'use client';

// Perfil split into tabs. "Cliente" holds notes, name, contracted lines, the profile questions and the
// persona data in one flow; Domicilio, Autos and Familia (last) each get their own tab.
import type { JSX } from 'react';
import type { ClientDetail } from '@/lib/crm/client-types';
import type { Portfolio } from '@/lib/crm/portfolio-types';
import { Family } from './client-family';
import { ClientSections } from './client-sections';
import { SectionTabs, type SectionTab } from './controls/section-tabs';
import { CarIcon, GroupIcon, PinIcon, PolicyIcon, UserIcon } from './icons';
import { ClientDocumentsPanel } from './portfolio/client-documents';
import { AddressFields, VehiclesPanel } from './portfolio/profile-portfolio-sections';

type TabId = 'cliente' | 'domicilio' | 'autos' | 'documentos' | 'familia';

const TABS: readonly SectionTab<TabId>[] = [
  { id: 'cliente', label: 'Cliente', Icon: UserIcon },
  { id: 'domicilio', label: 'Domicilio', Icon: PinIcon },
  { id: 'autos', label: 'Autos', Icon: CarIcon },
  { id: 'documentos', label: 'Documentos', Icon: PolicyIcon },
  { id: 'familia', label: 'Familia', Icon: GroupIcon },
];

export interface ProfileSuggestions {
  readonly business: readonly string[];
  readonly occupation: readonly string[];
}

interface Props {
  detail: ClientDetail;
  portfolio: Portfolio;
  suggestions: ProfileSuggestions;
  agentId?: string | undefined;
  onReload: () => void;
}

function ClientTab(props: Props): JSX.Element {
  return (
    <ClientSections
      detail={props.detail}
      person={props.portfolio.person}
      suggestions={props.suggestions}
      viewAs={props.agentId}
    />
  );
}

export function ProfileTabs(props: Props): JSX.Element {
  const common = { agentId: props.agentId, onDone: props.onReload };
  return (
    <SectionTabs label="Perfil del cliente" tabs={TABS}>
      {(tab) =>
        tab === 'cliente' ? (
          <ClientTab {...props} />
        ) : tab === 'domicilio' ? (
          <AddressFields person={props.portfolio.person} />
        ) : tab === 'autos' ? (
          <VehiclesPanel portfolio={props.portfolio} {...common} />
        ) : tab === 'documentos' ? (
          <ClientDocumentsPanel portfolio={props.portfolio} {...common} />
        ) : (
          <Family portfolio={props.portfolio} viewAs={props.agentId} onDone={props.onReload} />
        )
      }
    </SectionTabs>
  );
}
