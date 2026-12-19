'use client';

// "Pólizas" tab inside the client drawer: the client's own policies, then the family's, then the
// cancelled ones, a way to add a policy, and the follow-ups that belong to no policy.
import type { JSX } from 'react';
import { mexicoToday } from '@/lib/crm/carrier-status';
import { orText, type PolicyView, type Portfolio } from '@/lib/crm/portfolio-types';
import { vehicleModelLabel } from '@/lib/crm/vehicle-model';
import type { FollowupStatusPatch, QueueEntry } from '../attention-v2/helpers';
import { useContactEditing } from '../contact-editing';
import { AddPolicy } from './add-policy';
import { PolicyCard } from './policy-card';
import { partitionClientFollowups } from './policy-followups';
import { groupPolicies } from './policy-grouping';
import { UnlinkedFollowupsSection } from './unlinked-followups';

export function PortfolioDetails(props: {
  readonly portfolio: Portfolio;
  readonly policyTarget?:
    { id: string | null; number: string | null; cancellation: boolean } | undefined;
  readonly queueEntries?: readonly QueueEntry[] | undefined;
  readonly agentId?: string | undefined;
  readonly onDone: () => void;
  readonly onFollowupChange?: ((patch: FollowupStatusPatch) => void) | undefined;
  readonly onOpenWhatsApp?: (() => void) | undefined;
}): JSX.Element {
  const { person, vehicles, policies } = props.portfolio;
  const today = mexicoToday();
  const carModel = new Map(vehicles.map((v) => [v.id, vehicleModelLabel(v)]));
  const carDetails = new Map(
    vehicles.map((v) => [
      v.id,
      [[v.brand, v.description].filter((x) => x !== null).join(' '), v.model_year, v.plates]
        .filter((x) => x !== null && x !== '')
        .join(' · '),
    ]),
  );
  const { main, members } = props.portfolio.group;
  const insuredOptions = [person, ...(main === null ? [] : [main]), ...members].map((p) => ({
    id: p.id,
    name: orText(p.name, 'Sin nombre'),
  }));
  const { byPolicyId, unlinked } = partitionClientFollowups(
    props.queueEntries ?? [],
    person.id,
    policies,
  );
  const noop = (): void => undefined;
  const onFollowupChange = props.onFollowupChange ?? noop;

  const { showToast } = useContactEditing();
  const groups = groupPolicies({
    policies,
    personId: person.id,
    today,
    followupsByPolicy: byPolicyId,
  });

  function isTarget(policy: PolicyView): boolean {
    const target = props.policyTarget;
    if (target === undefined) return false;
    return (
      target.id === policy.id || (target.id === null && target.number === policy.policy_number)
    );
  }

  function renderPolicy(policy: PolicyView): JSX.Element {
    const targeted = isTarget(policy);
    return (
      <PolicyCard
        key={policy.id}
        policy={policy}
        personId={person.id}
        focused={targeted}
        openCancellation={targeted && props.policyTarget?.cancellation === true}
        carModel={policy.vehicle_id === null ? undefined : carModel.get(policy.vehicle_id)}
        carDetails={policy.vehicle_id === null ? undefined : carDetails.get(policy.vehicle_id)}
        insuredOptions={insuredOptions}
        onPeopleChange={props.onDone}
        today={today}
        followups={byPolicyId.get(policy.id) ?? []}
        documents={(props.portfolio.documents ?? []).filter((doc) => doc.policy_id === policy.id)}
        agentId={props.agentId}
        onFollowupChange={onFollowupChange}
        showToast={showToast}
      />
    );
  }

  return (
    <div className="space-y-4">
      {policies.length === 0 ? (
        <p className="rounded-lg border border-dashed border-neutral-200 px-4 py-6 text-center text-sm text-neutral-500">
          Sin pólizas registradas.
        </p>
      ) : (
        <>
          {groups.own.length > 0 ? (
            <div className="space-y-2.5">{groups.own.map(renderPolicy)}</div>
          ) : null}

          {groups.family.length > 0 ? (
            <section className="space-y-2 pt-1">
              <h3 className="label-caps font-medium text-neutral-500">Del grupo familiar</h3>
              <div className="space-y-2.5">{groups.family.map(renderPolicy)}</div>
            </section>
          ) : null}

          {groups.cancelled.length > 0 ? (
            <section className="space-y-2 pt-1">
              <h3 className="label-caps font-medium text-neutral-500">Canceladas</h3>
              <div className="space-y-2.5">{groups.cancelled.map(renderPolicy)}</div>
            </section>
          ) : null}
        </>
      )}

      <AddPolicy portfolio={props.portfolio} agentId={props.agentId} onDone={props.onDone} />

      <UnlinkedFollowupsSection
        entries={unlinked}
        contactId={person.id}
        agentId={props.agentId}
        onFollowupChange={onFollowupChange}
        onOpenWhatsApp={props.onOpenWhatsApp}
      />
    </div>
  );
}
