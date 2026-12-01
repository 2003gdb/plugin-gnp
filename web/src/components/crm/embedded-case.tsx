'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { JSX } from 'react';
import {
  checkCaseCorrection,
  loadCaseWorkspace,
  refreshCaseFile,
  submitCaseCorrection,
} from '@/app/actions/case-file';
import { checkEngineControl, sendCaseControl } from '@/app/actions/case-controls';
import type { CaseWorkspaceData } from '@/lib/engine-portal/case-file';
import type { ContactLinks } from '@/lib/crm/clients-data';
import { ISSUE_TEXT } from '@/lib/engine-portal/result';
import { CaseWorkspace } from './case-workspace';
import { CasePicker, selectedLinkedCase } from './case-picker';

type LoadedCase =
  | { state: 'loading' }
  | { state: 'error'; message: string }
  | { state: 'ready'; value: CaseWorkspaceData };

export function EmbeddedCases({ links }: { links: ContactLinks }): JSX.Element {
  const [choice, setChoice] = useState('');
  const selected = selectedLinkedCase(links.ids, choice);
  return (
    <section className="space-y-4">
      <p className="text-sm text-neutral-500">
        Elige el expediente. Los sujetos, datos, historial y controles pertenecen a ese caso, no al
        contacto de la agenda.
      </p>
      <CasePicker links={links} selected={selected} onSelect={setChoice} />
      {selected === '' ? null : <EmbeddedCase key={selected} conversationId={selected} />}
      <Link href="/clientes" className="text-sm underline">
        Consultar todos los expedientes
      </Link>
    </section>
  );
}
function EmbeddedCase({ conversationId }: { conversationId: string }): JSX.Element {
  const [result, setResult] = useState<LoadedCase>({ state: 'loading' });
  useEffect(() => {
    let current = true;
    loadCaseWorkspace(conversationId)
      .then((loaded) => {
        if (current)
          setResult(
            loaded.ok
              ? { state: 'ready', value: loaded.value }
              : { state: 'error', message: ISSUE_TEXT[loaded.error] },
          );
      })
      .catch(() => {
        if (current) setResult({ state: 'error', message: 'No se pudo cargar el expediente.' });
      });
    return () => {
      current = false;
    };
  }, [conversationId]);
  return (
    <div className="space-y-4">
      <Link href={`/clientes/casos/${conversationId}`} className="text-sm underline">
        Abrir expediente en página completa
      </Link>
      {result.state === 'loading' ? (
        <p role="status">Cargando expediente…</p>
      ) : result.state === 'error' ? (
        <p role="alert">{result.message}</p>
      ) : (
        <CaseWorkspace
          initial={result.value.file}
          canEdit={result.value.canEdit}
          canControl={result.value.canControl}
          controls={{ submit: sendCaseControl, inspect: checkEngineControl }}
          operations={{
            submit: submitCaseCorrection,
            inspect: checkCaseCorrection,
            refresh: refreshCaseFile,
          }}
        />
      )}
    </div>
  );
}
