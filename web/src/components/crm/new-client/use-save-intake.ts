'use client';
import { useEffect, useRef, useState } from 'react';
import type { ClientDraft } from './use-client-draft';
import type { SelectedDocument } from './use-document-reader';
import { createClient } from '@/lib/supabase/client';
import {
  cleanupUploadedDocumentsAction,
  createClientAction,
  prepareDocumentUploadsAction,
} from '@/app/(app)/clientes/new-client-actions';
import {
  CLIENT_DOCUMENTS_BUCKET,
  isAllowedDocumentMime,
  sanitizeDocumentName,
  type DocumentUploadRequest,
  type UploadedDocument,
} from '@/lib/crm/client-documents';
import { parseNewClient } from '@/lib/crm/new-client';

async function uploadOriginals(
  files: readonly SelectedDocument[],
  viewAs: string | undefined,
): Promise<{ ok: true; documents: UploadedDocument[] } | { ok: false; error: string }> {
  if (files.length === 0) return { ok: true, documents: [] };
  const requests: DocumentUploadRequest[] = [];
  for (const item of files) {
    if (!isAllowedDocumentMime(item.file.type)) {
      return { ok: false, error: 'Alguno de los archivos no tiene un formato permitido.' };
    }
    requests.push({
      kind: item.slot,
      name: sanitizeDocumentName(item.file.name),
      mime: item.file.type,
      size: item.file.size,
    });
  }
  const prepared = await prepareDocumentUploadsAction(requests, viewAs);
  if (!prepared.ok) return prepared;
  if (prepared.uploads.length !== files.length) {
    return { ok: false, error: 'No se pudo preparar la subida de archivos. Intenta de nuevo.' };
  }
  const storage = createClient().storage.from(CLIENT_DOCUMENTS_BUCKET);
  const uploadedPaths: string[] = [];
  const documents: UploadedDocument[] = [];
  for (const [index, item] of files.entries()) {
    const target = prepared.uploads[index];
    const req = requests[index];
    if (target === undefined || req === undefined) continue;
    const { error } = await storage.uploadToSignedUrl(target.path, target.token, item.file, {
      contentType: req.mime,
    });
    if (error !== null) {
      await cleanupUploadedDocumentsAction(uploadedPaths, viewAs).catch(() => undefined);
      return {
        ok: false,
        error:
          'No se pudieron subir los archivos originales. Revisa tu conexión e intenta de nuevo.',
      };
    }
    uploadedPaths.push(target.path);
    documents.push({ ...req, path: target.path });
  }
  return { ok: true, documents };
}

function discardOriginals(
  documents: readonly UploadedDocument[],
  viewAs: string | undefined,
): Promise<void> {
  return cleanupUploadedDocumentsAction(
    documents.map((doc) => doc.path),
    viewAs,
  ).catch(() => undefined);
}

export function useSave(
  props: { viewAs: string | undefined; onCreated: (id: string) => void },
  draft: ClientDraft,
  files: readonly SelectedDocument[],
): {
  saving: boolean;
  error: string | undefined;
  save: () => Promise<void>;
} {
  const inFlight = useRef(false);
  const saveId = useRef<string | null>(null);
  const staged = useRef<{ selection: string; documents: UploadedDocument[] } | null>(null);
  const { viewAs } = props;
  useEffect(
    () => () => {
      const batch = staged.current;
      if (batch !== null) {
        void discardOriginals(batch.documents, viewAs);
      }
    },
    [viewAs],
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  async function save(): Promise<void> {
    if (inFlight.current) return;
    const local = parseNewClient(draft.state.draft);
    if (!local.ok) {
      setError(local.error);
      return;
    }
    inFlight.current = true;
    setSaving(true);
    setError(undefined);
    try {
      saveId.current ??= crypto.randomUUID();
      const selection = JSON.stringify(files.map((file) => file.id));
      if (staged.current?.selection !== selection) {
        if (staged.current !== null) {
          await discardOriginals(staged.current.documents, viewAs);
          staged.current = null;
        }
        const uploaded = await uploadOriginals(files, viewAs);
        if (!uploaded.ok) {
          setError(uploaded.error);
          return;
        }
        staged.current = { selection, documents: uploaded.documents };
      }
      const { documents } = staged.current;
      const payload = { ...draft.state.draft, documents };
      const result = await createClientAction(payload, viewAs, saveId.current);
      if (result.ok) {
        staged.current = null;
        props.onCreated(result.id);
      } else {
        if (result.retryUpload === true) {
          staged.current = null;
          void discardOriginals(documents, viewAs);
        }
        setError(result.error);
      }
    } catch {
      setError('No se pudo guardar. Revisa tu conexión e intenta de nuevo.');
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }
  return { saving, error, save };
}
