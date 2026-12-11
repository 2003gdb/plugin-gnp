'use client';

// Persona, Domicilio, Grupo y Autos moved into Perfil (preserving all data, controls, and autosave).
// Name parts (`first_names`, `last_name_1`, `last_name_2`) are already edited at the top of Perfil,
// so they are omitted from the Persona collapsible section to prevent duplicate inputs.
// Each vehicle displays its policy-derived insurance status pill and duplicate-vehicle merge notice.
import type { JSX } from 'react';
import { mexicoToday } from '@/lib/crm/carrier-status';
import { orText, type Portfolio } from '@/lib/crm/portfolio-types';
import { findDuplicateVehicleGroups, vehicleInsuranceStatus } from '@/lib/crm/vehicle-status';
import { Pill } from '../avatar';
import { CarIcon, GroupIcon, HomeIcon, UserIcon } from '../icons';
import { PropSection } from '../props';
import { AddForms } from './add-forms';
import { GroupActions } from './group-actions';
import { PortfolioFields, PortfolioSection, vehicleLabel } from './section';
import { VehicleDuplicateMergeList } from './vehicle-duplicate-merge';

const DUPLICATED_NAME_FIELDS = ['first_names', 'last_name_1', 'last_name_2'] as const;
const DERIVED_VEHICLE_FIELDS = ['insured'] as const;

export function ProfilePortfolioSections(props: {
  readonly portfolio: Portfolio;
  readonly agentId?: string | undefined;
  readonly onDone: () => void;
}): JSX.Element {
  const { person, group, vehicles, policies } = props.portfolio;
  const common = { agentId: props.agentId, onDone: props.onDone };
  const today = mexicoToday();
  const duplicateGroups = findDuplicateVehicleGroups(vehicles, policies, today);
  const groupMeta =
    group.main !== null
      ? `de ${group.main.name}`
      : group.members.length > 0
        ? `${String(group.members.length + 1)} personas`
        : undefined;
  const personMeta = [person.rfc, person.email].filter((x) => x !== null && x !== '').join(' · ');

  return (
    <div className="space-y-6">
      <PropSection title="Datos y grupo">
        <div className="space-y-2">
          <PortfolioSection
            icon={<UserIcon />}
            title="Persona"
            meta={personMeta === '' ? undefined : personMeta}
          >
            <PortfolioFields
              entity="contact"
              sections={[
                'Persona',
                'Datos fiscales',
                ...(person.person_type === 'moral' ? ['Persona moral'] : []),
              ]}
              exclude={DUPLICATED_NAME_FIELDS}
              row={person}
              showAll
            />
          </PortfolioSection>
          <PortfolioSection
            icon={<HomeIcon />}
            title="Domicilio"
            meta={person.postal_code ?? undefined}
          >
            <PortfolioFields entity="contact" sections={['Domicilio']} row={person} showAll />
          </PortfolioSection>
          <PortfolioSection icon={<GroupIcon />} title="Grupo" meta={groupMeta}>
            <GroupActions portfolio={props.portfolio} {...common} />
          </PortfolioSection>
        </div>
      </PropSection>

      <PropSection title="Autos">
        <div className="space-y-2">
          <VehicleDuplicateMergeList
            groups={duplicateGroups}
            policies={policies}
            today={today}
            agentId={props.agentId}
            onDone={props.onDone}
          />
          {vehicles.length === 0 ? (
            <p className="text-xs text-neutral-500">Sin autos registrados.</p>
          ) : (
            vehicles.map((v) => {
              const status = vehicleInsuranceStatus(v, policies, today);
              return (
                <PortfolioSection
                  key={v.id}
                  icon={<CarIcon />}
                  title={orText(vehicleLabel(v), 'Carro')}
                  badge={<Pill tone={status.tone}>{status.label}</Pill>}
                >
                  <PortfolioFields
                    entity="vehicle"
                    sections={['Carro']}
                    exclude={DERIVED_VEHICLE_FIELDS}
                    row={v}
                    showAll
                  />
                </PortfolioSection>
              );
            })
          )}
          <AddForms portfolio={props.portfolio} only="vehicle" {...common} />
        </div>
      </PropSection>
    </div>
  );
}
