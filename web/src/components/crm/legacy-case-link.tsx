'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import type { JSX } from 'react';
import type { ActionAccepted } from '@insurance-agent-platform/contracts';
import { Button, Card, ErrorText } from '@/components/ui';
import type { LegacyAssociation, LegacyLinkAction } from '@/lib/engine-portal/legacy-links';
import { refreshedLegacyChoice, eligibleLegacyChoice } from '@/lib/engine-portal/legacy-selection';
import type { LegacyChoice } from '@/lib/engine-portal/legacy-selection';
import { ISSUE_TEXT } from '@/lib/engine-portal/result';
import type { PortalResult } from '@/lib/engine-portal/result';
import { ControlReceipt, ControlRetry } from './control-receipt';
import { ControlBox } from './controls/field';
import { SelectInput } from './controls/select-input';
import { formatPhone } from './format';
import { useEngineControl } from './use-engine-control';

interface LinkOperations {
  readonly submit: (input: unknown) => Promise<PortalResult<ActionAccepted>>;
  readonly inspect: (input: unknown) => Promise<PortalResult<ActionAccepted>>;
  readonly refresh: (conversationId: string) => Promise<PortalResult<LegacyAssociation>>;
}
interface LinkProps {
  readonly conversationId: string;
  readonly initial: PortalResult<LegacyAssociation>;
  readonly configured: boolean;
  readonly operations: LinkOperations;
}
function useLegacyLink(props: LinkProps) {
  const router = useRouter();
  const [view, setView] = useState(props.initial);
  const [choice, setChoice] = useState<LegacyChoice>({ selected: '', confirmed: false });
  const [refreshing, startRefresh] = useTransition();
  function setFreshView(next: PortalResult<LegacyAssociation>): void {
    setView(next);
    setChoice((current) => refreshedLegacyChoice(current, next));
  }
  const load = async (): Promise<void> => {
    try {
      const next = await props.operations.refresh(props.conversationId);
      setFreshView(next);
      if (next.ok && next.value.contact !== null && (!view.ok || view.value.contact === null))
        router.refresh();
    } catch {
      setFreshView({ ok: false, error: 'unavailable' });
    }
  };
  const control = useEngineControl<LegacyLinkAction>({ ...props.operations, reload: load });
  const blocked =
    !props.configured ||
    control.pending ||
    control.locked ||
    refreshing ||
    !view.ok ||
    view.value.link !== null ||
    view.value.conversationId !== props.conversationId ||
    control.progress.receipt?.status === 'done';
  return { view, choice, setChoice, refreshing, startRefresh, load, control, blocked };
}

export function LegacyCaseLink(props: LinkProps): JSX.Element {
  const state = useLegacyLink(props);
  const ready = !state.blocked && eligibleLegacyChoice(state.choice, state.view);
  function submit(): void {
    if (!ready) return;
    state.control.submit({
      kind: 'link_legacy_contact',
      action_id: crypto.randomUUID(),
      conversation_id: props.conversationId,
      legacy_contact_id: state.choice.selected,
    });
  }
  return (
    <Card className="space-y-4">
      <h2 className="text-lg font-semibold">Contacto vinculado</h2>
      <p className="text-sm text-neutral-600">
        Elige el contacto que corresponde a este expediente. Sus datos e historial se conservan por
        separado.
      </p>
      <AssociationView
        view={state.view}
        choice={state.choice}
        blocked={state.blocked}
        select={(id) => {
          state.setChoice({ selected: id, confirmed: false });
        }}
        confirm={(confirmed) => {
          state.setChoice((current) => ({ ...current, confirmed }));
        }}
      />
      {!props.configured ? (
        <p className="text-sm">La conexión con el expediente todavía no está configurada.</p>
      ) : null}
      <Button disabled={!ready} onClick={submit}>
        Vincular contacto elegido
      </Button>
      <ControlReceipt progress={state.control.progress} label="Vínculo de contacto" />
      <ControlRetry
        progress={state.control.progress}
        pending={state.control.pending}
        retry={state.control.retry}
      />
      <Button
        variant="secondary"
        disabled={state.control.pending || state.refreshing}
        onClick={() => {
          state.startRefresh(state.load);
        }}
      >
        Actualizar vínculo
      </Button>
    </Card>
  );
}
interface SelectionProps {
  readonly choice: LegacyChoice;
  readonly blocked: boolean;
  readonly select: (id: string) => void;
  readonly confirm: (value: boolean) => void;
}
function AssociationView(
  props: SelectionProps & { readonly view: PortalResult<LegacyAssociation> },
): JSX.Element {
  if (!props.view.ok) return <ErrorText>{ISSUE_TEXT[props.view.error]}</ErrorText>;
  const contact = props.view.value.contact;
  return contact === null ? (
    <LinkSelection {...props} view={props.view.value} />
  ) : (
    <Link href={`/clientes/${contact.id}`} className="underline">
      {contact.name !== '' ? contact.name : formatPhone(contact.wa_id)} · Ver contacto
    </Link>
  );
}
function LinkSelection(props: SelectionProps & { readonly view: LegacyAssociation }): JSX.Element {
  return (
    <div className="space-y-3">
      <label className="block space-y-1">
        <span className="text-sm">Contacto de tu cuenta</span>
        <ControlBox>
          <SelectInput
            label="Contacto de tu cuenta"
            value={props.choice.selected}
            disabled={props.blocked}
            onChange={(id) => {
              props.select(id);
              props.confirm(false);
            }}
            options={[
              { value: '', label: 'Selecciona un contacto' },
              ...props.view.candidates.map((row) => ({
                value: row.id,
                label: `${row.name !== '' ? row.name : 'Sin nombre'} · ${formatPhone(row.wa_id)}`,
              })),
            ]}
          />
        </ControlBox>
      </label>
      {props.view.candidates.length === 0 ? (
        <p className="text-sm">No hay contactos disponibles para vincular.</p>
      ) : null}
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          checked={props.choice.confirmed}
          disabled={props.blocked || props.choice.selected === ''}
          onChange={(event) => {
            props.confirm(event.target.checked);
          }}
        />
        Confirmo que elegí el contacto correcto para este expediente.
      </label>
    </div>
  );
}
