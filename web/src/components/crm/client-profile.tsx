'use client';
// "Perfil", the first tab of the client card, split into Cliente, Domicilio, Grupo y familia and Autos.
import { useEffect, useState } from 'react';
import type { JSX } from 'react';
import { profileSuggestionsAction } from '@/app/(app)/clientes/profile-actions';
import type { ClientDetail } from '@/lib/crm/clients-data';
import { ProfileTabs } from './client-data-tabs';
import { ClientDetails } from './client-details';
import { FormSection } from './controls/form-section';
import { UserIcon } from './icons';

/** The businesses and jobs César already wrote, offered while typing. */
function useProfileSuggestions(viewAs: string | undefined) {
  const [lists, setLists] = useState<{ business: string[]; occupation: string[] }>({
    business: [],
    occupation: [],
  });
  useEffect(() => {
    let live = true;
    void profileSuggestionsAction(viewAs === undefined ? {} : { agentId: viewAs }).then((found) => {
      if (live) setLists(found);
    });
    return () => {
      live = false;
    };
  }, [viewAs]);
  return lists;
}

export function ClientProfile(props: {
  detail: ClientDetail;
  viewAs?: string | undefined;
  onReload: () => void;
}): JSX.Element {
  const { detail } = props;
  const suggestions = useProfileSuggestions(props.viewAs);
  const portfolio = detail.portfolio;
  if (portfolio === null) {
    return (
      <FormSection title="Relación comercial" Icon={UserIcon}>
        <ClientDetails detail={detail} />
      </FormSection>
    );
  }
  return (
    <div className="@container">
      <ProfileTabs
        detail={detail}
        portfolio={portfolio}
        suggestions={suggestions}
        agentId={props.viewAs}
        onReload={props.onReload}
      />
    </div>
  );
}
