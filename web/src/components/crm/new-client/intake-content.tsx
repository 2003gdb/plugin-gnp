'use client';

import type { JSX } from 'react';
import { Button } from '../controls/button';
import { CheckCircleIcon, UserIcon } from '../icons';
import type { ExistingClient } from '@/lib/crm/new-client';
import type { Portfolio } from '@/lib/crm/portfolio-types';
import { IntakeUpload } from './document-step';
import type { IntakeMode, IntakeStep } from './intake-flow';
import {
  addressText,
  fullName,
  ProfileSummary,
  PolicyDataSummary,
  IntakeDataDisclosure,
  vehicleText,
} from './intake-summary';
import { ClientSearch, SuggestedClients, type useIntakeMatches } from './intake-matches';
import { IntakeGender } from './intake-gender';
import { AddressFields, IdentityFields, PolicyEditor } from './review-step';
import type { ClientDraft } from './use-client-draft';
import type { DocumentReader, SelectedDocument } from './use-document-reader';

interface ContentProps {
  step: IntakeStep;
  mode: IntakeMode;
  reader: DocumentReader;
  draft: ClientDraft;
  portfolio: Portfolio | undefined;
  recipient: ExistingClient | undefined;
  quickPolicy: boolean;
  matches: ReturnType<typeof useIntakeMatches>;
  ignoreMatch: boolean;
  unrecognized: boolean;
  viewAs: string | undefined;
  files: readonly SelectedDocument[];
  editorOpen: boolean;
  onToggleEditor: () => void;
  onSelect: (client: ExistingClient) => void;
  onNew: () => void;
  onEditStep: (step: IntakeStep) => void;
  onIgnoreMatch: () => void;
}

export function IntakeContent(props: ContentProps): JSX.Element {
  const { step, reader, draft, portfolio } = props;
  const upload = {
    busy: reader.busy,
    slots: reader.slots,
    files: reader.files,
    onFiles: reader.read,
    onRemove: reader.remove,
  };
  const fields = {
    state: draft.state,
    portfolio,
    onEdit: draft.edit,
    onPhone: draft.setPhone,
    allowRemote: props.viewAs === undefined,
  };
  const policy = {
    ...fields,
    onSelectVehicle: draft.selectVehicle,
    onAddPolicy: draft.addPolicy,
    uploadedSlots: props.files.map((file) => file.slot),
  };
  const disclosure = { open: props.editorOpen, onToggle: props.onToggleEditor };
  const policySummary = <PolicyDataSummary state={draft.state} />;
  const identity = [fullName(draft.state), draft.state.draft.phone.number]
    .filter(Boolean)
    .join(' · ');
  const hasPolicy =
    props.files.some((file) => file.slot === 'poliza') ||
    draft.state.draft.policies.some((item) => Object.values(item.fields).some(Boolean));

  if (step === 'file' || step === 'policy') {
    return (
      <div className="space-y-3">
        <IntakeUpload {...upload} kind="poliza" />
        <IntakeDataDisclosure
          {...disclosure}
          label={
            hasPolicy
              ? 'Editar póliza'
              : step === 'file'
                ? 'Continuar sin archivo'
                : 'Ingresar póliza'
          }
          preview={policySummary}
        >
          <PolicyEditor
            {...policy}
            showPolicy
            allowMore={step === 'policy'}
            showVehicle={false}
            allowVehicle={false}
          />
        </IntakeDataDisclosure>
      </div>
    );
  }
  if (step === 'match') return <PolicyRecipient {...props} />;
  if (step === 'identity') {
    const hasIdentity = identity !== '' || props.files.some((file) => file.slot === 'ine');
    return (
      <>
        <IntakeUpload {...upload} kind="ine" />
        <IntakeDataDisclosure
          {...disclosure}
          label={hasIdentity ? 'Editar identidad' : 'Continuar sin archivo'}
          preview={
            hasIdentity ? (
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 break-words">{identity}</span>
                <IntakeGender {...fields} />
              </div>
            ) : (
              ''
            )
          }
        >
          <IdentityFields {...fields} />
        </IntakeDataDisclosure>
      </>
    );
  }
  if (step === 'address')
    return (
      <>
        <IntakeUpload {...upload} kind="domicilio" />
        <IntakeDataDisclosure
          {...disclosure}
          label="Datos del domicilio"
          preview={addressText(draft.state)}
        >
          <AddressFields {...fields} />
        </IntakeDataDisclosure>
      </>
    );
  if (step === 'vehicle')
    return (
      <>
        <IntakeUpload {...upload} kind="vehicle" />
        <IntakeDataDisclosure
          {...disclosure}
          label="Datos del auto"
          preview={vehicleText(draft.state)}
        >
          <PolicyEditor {...policy} showPolicy={false} showVehicle allowVehicle={false} />
        </IntakeDataDisclosure>
      </>
    );

  return (
    <div className="space-y-4">
      {props.recipient !== undefined ? (
        <div className="flex items-center gap-3 rounded-lg border border-neutral-200 bg-neutral-50 px-3.5 py-3 text-sm">
          <UserIcon />
          <div>
            <p className="text-xs text-neutral-600">Ficha de destino</p>
            <p className="font-medium">{props.recipient.name}</p>
          </div>
        </div>
      ) : null}
      {props.quickPolicy ? null : (
        <ProfileSummary state={draft.state} mode={props.mode} onEditStep={props.onEditStep} />
      )}
      {props.recipient === undefined && props.matches.clients.length > 0 && !props.ignoreMatch ? (
        <div className="space-y-2 rounded-lg bg-amber-50 p-3.5">
          <p className="text-sm font-medium">Encontramos fichas que podrían ser de este cliente</p>
          <SuggestedClients clients={props.matches.clients} onSelect={props.onSelect} />
          <Button variant="link" onClick={props.onIgnoreMatch}>
            Crear una ficha nueva
          </Button>
        </div>
      ) : null}
      {props.recipient === undefined && props.matches.incomplete ? (
        <LookupError onRetry={props.matches.retry} />
      ) : null}
      {props.mode === 'policy' ? (
        <IntakeDataDisclosure {...disclosure} label="Editar póliza" preview={policySummary}>
          <PolicyEditor {...policy} showPolicy showVehicle={false} allowVehicle={false} />
        </IntakeDataDisclosure>
      ) : null}
      {props.files.length > 0 ? (
        <p className="text-xs text-neutral-600">
          {props.files.length === 1
            ? 'Se guardará 1 archivo original en la ficha.'
            : `Se guardarán ${String(props.files.length)} archivos originales en la ficha.`}
        </p>
      ) : null}
    </div>
  );
}

function LookupError(props: { onRetry: () => void }): JSX.Element {
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm text-neutral-700">
      <span role="status">La búsqueda automática quedó incompleta.</span>
      <Button variant="link" size="sm" onClick={props.onRetry}>
        Volver a buscar
      </Button>
    </div>
  );
}

function PolicyRecipient(props: ContentProps): JSX.Element {
  const { matches, draft } = props;
  const person = fullName(draft.state);
  const fields = draft.state.draft.policies[0]?.fields;
  const policyLabel = [fields?.['insurer'], fields?.['policy_number']].filter(Boolean).join(' · ');
  return (
    <div className="space-y-4">
      {policyLabel !== '' || person !== '' ? (
        <div className="rounded-lg border border-neutral-200 bg-neutral-50 px-3.5 py-3 text-sm">
          {person !== '' ? <p className="font-medium">{person}</p> : null}
          {policyLabel !== '' ? <p className="text-neutral-600">{policyLabel}</p> : null}
        </div>
      ) : null}
      {matches.pending ? (
        <p role="status" className="text-sm text-neutral-600">
          Buscando coincidencias…
        </p>
      ) : null}
      {matches.incomplete ? <LookupError onRetry={matches.retry} /> : null}
      {matches.clients.length > 0 ? (
        <div className="space-y-2">
          <p className="text-sm font-medium">Selecciona la ficha del cliente</p>
          <SuggestedClients clients={matches.clients} onSelect={props.onSelect} />
        </div>
      ) : !matches.pending && !matches.incomplete ? (
        <p role="status" className="text-sm text-neutral-700">
          {props.unrecognized
            ? 'Busca al cliente para vincular la póliza.'
            : 'No encontramos coincidencias con los datos de la póliza.'}
        </p>
      ) : null}
      <ClientSearch viewAs={props.viewAs} onSelect={props.onSelect} />
      <div className="border-t border-neutral-200 pt-3">
        <Button
          variant="secondary"
          icon={<UserIcon />}
          disabled={matches.pending}
          onClick={props.onNew}
        >
          Crear nuevo cliente
        </Button>
      </div>
    </div>
  );
}

export function IntakeSuccess(props: { name: string }): JSX.Element {
  return (
    <div className="space-y-3 py-7">
      <span className="inline-flex size-10 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 [&>svg]:size-6">
        <CheckCircleIcon />
      </span>
      <p className="text-sm text-neutral-600">{props.name}</p>
    </div>
  );
}
