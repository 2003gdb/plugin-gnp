'use client';

// Domicilio and Autos tabs of Perfil (see client-data-tabs.tsx).
// Each vehicle displays its policy-derived insurance status pill and duplicate-vehicle merge notice.
import type { JSX } from 'react';
import { mexicoToday } from '@/lib/crm/carrier-status';
import { orText, type PersonView, type Portfolio } from '@/lib/crm/portfolio-types';
import { findDuplicateVehicleGroups, vehicleInsuranceStatus } from '@/lib/crm/vehicle-status';
import { Pill } from '../avatar';
import { AddCar } from './add-forms';
import { AttachedDocuments } from './attached-documents';
import { PortfolioFields, PortfolioSection, vehicleLabel } from './section';
import { VehicleDuplicateMergeList } from './vehicle-duplicate-merge';

const DERIVED_VEHICLE_FIELDS = ['insured'] as const;

/** The Domicilio fields, all shown at once. */
export function AddressFields({ person }: { readonly person: PersonView }): JSX.Element {
  return <PortfolioFields entity="contact" sections={['Domicilio']} row={person} showAll />;
}

/** The client's cars: duplicate notices, one card per car with its insurance pill, and "+ Carro". */
export function VehiclesPanel(props: {
  readonly portfolio: Portfolio;
  readonly agentId?: string | undefined;
  readonly onDone: () => void;
}): JSX.Element {
  const { vehicles, policies } = props.portfolio;
  const common = { agentId: props.agentId, onDone: props.onDone };
  const today = mexicoToday();
  const duplicateGroups = findDuplicateVehicleGroups(vehicles, policies, today);
  return (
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
          const title = orText(
            [v.brand, v.description, v.model_year].filter((x) => x !== null).join(' '),
            orText(vehicleLabel(v), 'Carro'),
          );
          const subParts = [v.plates, v.vin].filter((x): x is string => x !== null && x !== '');
          return (
            <PortfolioSection
              key={v.id}
              title={title}
              subtitle={
                subParts.length === 0 ? undefined : (
                  <span className="font-mono text-[11.5px] tracking-tight text-neutral-500">
                    {subParts.join(' · ')}
                  </span>
                )
              }
              badge={<Pill tone={status.tone}>{status.label}</Pill>}
            >
              <PortfolioFields
                entity="vehicle"
                sections={['Carro']}
                exclude={DERIVED_VEHICLE_FIELDS}
                row={v}
                showAll
              />
              <AttachedDocuments
                documents={(props.portfolio.documents ?? []).filter((doc) => doc.vehicle_id === v.id)}
                agentId={props.agentId}
              />
            </PortfolioSection>
          );
        })
      )}
      <AddCar portfolio={props.portfolio} {...common} />
    </div>
  );
}
