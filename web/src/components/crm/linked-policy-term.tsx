import type { JSX } from 'react';
import { uuidSchema } from '@insurance-agent-platform/contracts';
import type { ConfirmedPolicyTerm } from '@insurance-agent-platform/contracts';
import { Button, Card, ErrorText } from '@/components/ui';
import type { PortalSession } from '@/lib/engine-portal/server';
import type { PortalResult } from '@/lib/engine-portal/result';
import { formatPolicyNumber } from '@/lib/crm/policy-number';
import { createClient } from '@/lib/supabase/server';
import { ControlBox } from './controls/field';
import { SelectInput } from './controls/select-input';
import { formatDay } from './format';
import { PolicyTermReviewForm } from './portfolio/policy-term-review';
import type { PolicyView } from '@/lib/crm/portfolio-types';

type PolicyChoice = Pick<
  PolicyView,
  | 'insurer'
  | 'issued_on'
  | 'start_on'
  | 'end_on'
  | 'cancelled'
  | 'cancel_ot'
  | 'cancel_date'
  | 'updated_at'
> & { readonly id: string; readonly policy_number: string };
const POLICY_PAGE_SIZE = 100;

async function linkedPolicies(
  tenantId: string,
  contactId: string,
): Promise<PortalResult<readonly PolicyChoice[]>> {
  const db = await createClient();
  const choices: PolicyChoice[] = [];
  let after: string | undefined;
  do {
    const page = db
      .from('policy_people')
      .select(
        'policy_id, policy:policies!policy_people_agent_id_policy_id_fkey!inner(insurer, policy_number, issued_on, start_on, end_on, cancelled, cancel_ot, cancel_date, updated_at)',
      )
      .eq('agent_id', tenantId)
      .eq('contact_id', contactId)
      .eq('role', 'contratante')
      .order('policy_id')
      .limit(POLICY_PAGE_SIZE);
    const rows = await (after === undefined ? page : page.gt('policy_id', after));
    if (rows.error !== null) return { ok: false, error: 'unavailable' };
    for (const { policy_id, policy } of rows.data) {
      const policyNumber = policy.policy_number?.trim() ?? '';
      if (policyNumber !== '')
        choices.push({ ...policy, id: policy_id, policy_number: policyNumber });
    }
    after = rows.data.length === POLICY_PAGE_SIZE ? rows.data.at(-1)?.policy_id : undefined;
  } while (after !== undefined);
  return { ok: true, value: choices };
}

/** The selected policy is read-only until the owner explicitly confirms its document. */
export async function LinkedPolicyTerm({
  conversationId,
  session,
  contactId,
  requestedPolicyId,
}: {
  readonly conversationId: string;
  readonly session: PortalSession;
  readonly contactId: string;
  readonly requestedPolicyId: unknown;
}): Promise<JSX.Element | null> {
  const policies = await linkedPolicies(session.tenantId, contactId);
  if (!policies.ok)
    return <ErrorText>No fue posible consultar las pólizas del contacto vinculado.</ErrorText>;
  const choices = policies.value;
  if (choices.length === 0) return null;
  const requested = uuidSchema.safeParse(requestedPolicyId);
  const selected = requested.success
    ? choices.find(({ id }) => id === requested.data.toLowerCase())
    : undefined;
  const result =
    selected === undefined
      ? undefined
      : await session.client.confirmedPolicyTerm(conversationId, selected.id);
  return (
    <>
      <Card className="space-y-3">
        <h2 className="text-lg font-semibold">Vigencia confirmada</h2>
        <PolicyTermForm choices={choices} selected={selected?.id} />
        {result === undefined ? null : <PolicyTermResult result={result} />}
      </Card>
      {selected === undefined ? null : (
        <CasePolicyReview
          key={`${selected.id}:${selected.updated_at}`}
          policy={selected}
          conversationId={conversationId}
        />
      )}
    </>
  );
}

function CasePolicyReview({
  policy,
  conversationId,
}: {
  readonly policy: PolicyChoice;
  readonly conversationId: string;
}): JSX.Element | null {
  const { issued_on, start_on, end_on } = policy;
  if (
    issued_on === null ||
    start_on === null ||
    end_on === null ||
    end_on < start_on ||
    policy.cancelled ||
    policy.cancel_date !== null ||
    (policy.cancel_ot?.trim() ?? '') !== ''
  )
    return null;
  return (
    <Card className="space-y-3">
      <h2 className="text-lg font-semibold">Revisar emisión y vigencia</h2>
      <p className="text-sm">
        {policy.insurer} · {formatPolicyNumber(policy.policy_number)}
      </p>
      <PolicyDates issued={issued_on} start={start_on} end={end_on} />
      <PolicyTermReviewForm policy={policy} conversationId={conversationId} />
    </Card>
  );
}

function PolicyTermForm({
  choices,
  selected,
}: {
  readonly choices: readonly PolicyChoice[];
  readonly selected: string | undefined;
}): JSX.Element {
  return (
    <form method="get" className="flex flex-wrap items-end gap-2">
      <label className="block space-y-1">
        <span className="text-sm">Póliza del contratante</span>
        <ControlBox>
          <SelectInput
            label="Póliza del contratante"
            name="policy_id"
            required
            defaultValue={selected ?? ''}
            options={[
              { value: '', label: 'Selecciona una póliza', disabled: true },
              ...choices.map(({ id, insurer, policy_number }) => ({
                value: id,
                label: `${insurer} · ${formatPolicyNumber(policy_number)}`,
              })),
            ]}
          />
        </ControlBox>
      </label>
      <Button type="submit" variant="secondary">
        Consultar vigencia
      </Button>
    </form>
  );
}

function PolicyTermResult({
  result,
}: {
  readonly result: PortalResult<ConfirmedPolicyTerm>;
}): JSX.Element {
  if (!result.ok)
    return result.error === 'not_found' ? (
      <p className="text-sm">
        La vigencia confirmada no está disponible para esta póliza y expediente.
      </p>
    ) : (
      <ErrorText>No fue posible consultar la vigencia. Vuelve a intentarlo.</ErrorText>
    );
  const { issued_on, start_on, end_on } = result.value;
  return <PolicyDates issued={issued_on} start={start_on} end={end_on} />;
}

function PolicyDates({
  issued,
  start,
  end,
}: {
  readonly issued: string;
  readonly start: string;
  readonly end: string;
}): JSX.Element {
  return (
    <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
      <div>
        <dt>Emisión</dt>
        <dd>{formatDay(issued)}</dd>
      </div>
      <div>
        <dt>Inicio</dt>
        <dd>{formatDay(start)}</dd>
      </div>
      <div>
        <dt>Fin</dt>
        <dd>{formatDay(end)}</dd>
      </div>
    </dl>
  );
}
