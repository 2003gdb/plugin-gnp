'use client';

// Opening and downloading saved client originals, plus the compact inline list shown inside
// a policy or vehicle card (kept free of dialog/action imports so cards stay lightweight).
import type { JSX } from 'react';
import {
  DOCUMENT_LABELS,
  documentFileUrl,
  formatDocumentSize,
} from '@/lib/crm/client-documents';
import type { ClientDocumentView } from '@/lib/crm/portfolio-types';
import { buttonClass } from '../controls/button';
import { DownloadIcon, ExternalLinkIcon } from '../icons';

export function DocumentActions(props: {
  readonly doc: ClientDocumentView;
  readonly agentId?: string | undefined;
}): JSX.Element {
  const openHref = documentFileUrl(props.doc.id, { agentId: props.agentId });
  const downloadHref = documentFileUrl(props.doc.id, { download: true, agentId: props.agentId });
  const linkStyle = buttonClass({ variant: 'ghost', size: 'sm' });
  return (
    <div className="flex shrink-0 items-center gap-1">
      <a
        href={openHref}
        target="_blank"
        rel="noopener noreferrer"
        className={linkStyle}
        aria-label={`Abrir ${props.doc.file_name}`}
      >
        <ExternalLinkIcon />
        <span>Abrir</span>
      </a>
      <a
        href={downloadHref}
        download={props.doc.file_name}
        className={linkStyle}
        aria-label={`Descargar ${props.doc.file_name}`}
      >
        <DownloadIcon />
        <span className="hidden @min-[26rem]:inline">Descargar</span>
      </a>
    </div>
  );
}

/** Compact inline list for documents linked to a specific policy or car (no nested cards). */
export function AttachedDocuments(props: {
  readonly documents: readonly ClientDocumentView[];
  readonly agentId?: string | undefined;
}): JSX.Element | null {
  if (props.documents.length === 0) return null;
  return (
    <div className="mt-3 border-t border-neutral-200/70 pt-2.5">
      <p className="px-2 text-xs font-medium text-neutral-600">Archivos originales</p>
      <ul className="mt-1 divide-y divide-neutral-100">
        {props.documents.map((doc) => (
          <li
            key={doc.id}
            className="flex flex-wrap items-center justify-between gap-2 px-2 py-1.5"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm text-neutral-900">{doc.file_name}</p>
              <p className="text-xs text-neutral-500 tabular-nums">
                {DOCUMENT_LABELS[doc.kind]} · {formatDocumentSize(doc.size_bytes)}
              </p>
            </div>
            <DocumentActions doc={doc} agentId={props.agentId} />
          </li>
        ))}
      </ul>
    </div>
  );
}
