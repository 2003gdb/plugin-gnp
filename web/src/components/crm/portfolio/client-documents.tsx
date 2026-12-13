'use client';

// Perfil → Documentos: all original files saved for this client, plus "+ Subir documentos".
import { useState, type JSX } from 'react';
import { DOCUMENT_LABELS, formatDocumentSize } from '@/lib/crm/client-documents';
import type { ClientDocumentView, Portfolio } from '@/lib/crm/portfolio-types';
import { formatPolicyNumber } from '@/lib/crm/policy-number';
import { Button } from '../controls/button';
import { PlusIcon, PolicyIcon } from '../icons';
import { NewClientDialog } from '../new-client/new-client-dialog';
import { DocumentActions } from './attached-documents';
import { vehicleLabel } from './vehicle-label';

const SHORT_DATE = new Intl.DateTimeFormat('es-MX', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

function formatUploadedDate(iso: string): string {
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? '' : SHORT_DATE.format(parsed);
}

export function formatLinkedDocumentTarget(
  doc: ClientDocumentView,
  portfolio: Portfolio,
): string | null {
  if (doc.policy_id !== null) {
    const policy = portfolio.policies.find((item) => item.id === doc.policy_id);
    if (policy !== undefined) {
      const number =
        policy.policy_number === null ? '' : ` ${formatPolicyNumber(policy.policy_number)}`;
      return `${policy.insurer}${number}`.trim();
    }
  }
  if (doc.vehicle_id !== null) {
    const car = portfolio.vehicles.find((item) => item.id === doc.vehicle_id);
    if (car !== undefined) {
      const label = vehicleLabel(car);
      return label !== '' ? label : (car.plates ?? car.vin ?? null);
    }
  }
  return null;
}

function DocumentRow(props: {
  readonly doc: ClientDocumentView;
  readonly portfolio: Portfolio;
  readonly agentId?: string | undefined;
}): JSX.Element {
  const { doc } = props;
  const linked = formatLinkedDocumentTarget(doc, props.portfolio);
  const date = formatUploadedDate(doc.created_at);
  const meta = [DOCUMENT_LABELS[doc.kind], linked, formatDocumentSize(doc.size_bytes), date]
    .filter((part): part is string => part !== null && part !== '')
    .join(' · ');
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        <span aria-hidden className="mt-0.5 shrink-0 text-neutral-400">
          <PolicyIcon />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-neutral-900">{doc.file_name}</p>
          <p className="truncate text-xs text-neutral-500 tabular-nums">{meta}</p>
        </div>
      </div>
      <DocumentActions doc={doc} agentId={props.agentId} />
    </li>
  );
}

export function ClientDocumentsPanel(props: {
  readonly portfolio: Portfolio;
  readonly agentId?: string | undefined;
  readonly onDone: () => void;
}): JSX.Element {
  const [open, setOpen] = useState(false);
  const documents = props.portfolio.documents ?? [];

  return (
    <div className="space-y-3">
      {documents.length === 0 ? (
        <div className="rounded-lg border border-dashed border-neutral-200 px-4 py-6 text-center">
          <p className="text-sm text-neutral-600">Sin documentos guardados.</p>
          <p className="mt-1 text-xs text-neutral-500">
            Sube la INE, comprobante de domicilio, tarjeta de circulación, factura o póliza para
            conservar los originales aquí.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-neutral-100 rounded-lg border border-neutral-200/80 bg-white">
          {documents.map((doc) => (
            <DocumentRow
              key={doc.id}
              doc={doc}
              portfolio={props.portfolio}
              agentId={props.agentId}
            />
          ))}
        </ul>
      )}

      <Button
        variant="ghost"
        icon={<PlusIcon />}
        onClick={() => {
          setOpen(true);
        }}
      >
        Subir documentos
      </Button>

      {open ? (
        <NewClientDialog
          viewAs={props.agentId}
          portfolio={props.portfolio}
          onClose={() => {
            setOpen(false);
          }}
          onCreated={() => {
            setOpen(false);
            props.onDone();
          }}
        />
      ) : null}
    </div>
  );
}
