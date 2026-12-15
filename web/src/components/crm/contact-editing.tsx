'use client';
// Every edit in the client panel goes through here: one queue and one updated_at stamp per row, so a
// profile, commercial or quote field of the same person never overwrites another. Saved values patch the
// cached client, so the panel opens again with them.
import { createContext, use, useEffect, useEffectEvent, useRef, useState } from 'react';
import type { JSX, ReactNode } from 'react';
import { editFieldAction } from '@/app/(app)/clientes/portfolio-actions';
import { updateContactField } from '@/app/actions/crm';
import type { ClientDetail } from '@/lib/crm/client-types';
import type { ClientField } from '@/lib/crm/field';
import { fieldDef, parseFieldValue, type Entity } from '@/lib/crm/portfolio-fields';
import { patchPortfolio } from '@/lib/crm/portfolio-types';
import { redirectIfSignedOut } from '@/lib/signed-out';
import { UndoToast, useUndoToast, type NextAction } from './attention-v2/undo-toast';
import { createContactEditor } from './contact-editor';
import { ReloadIcon } from './icons';
import {
  createPolicyEditHistory,
  policyEditKey,
  type PolicyEdit,
  type SavedPolicyEdit,
} from './policy-edit-history';
import { useSave } from './save-status';

type Result = { ok: true } | { ok: false; error: string };
type Editor = ReturnType<typeof createContactEditor>;

/** The row a field belongs to, with the updated_at it was read with. */
export interface RowTarget {
  readonly entity: Entity;
  readonly id: string;
  readonly updatedAt: string;
}

export interface ReviewStep {
  readonly message: string;
  readonly next?: NextAction | undefined;
}
type SaveHook = (field: string) => ReviewStep | null;

interface Editing {
  readonly readOnly: boolean;
  /** Commercial fields (name and lines) are the agent's only. */
  readonly disabled: boolean;
  /** A save failed in a way only a reload fixes. */
  readonly blocked: boolean;
  readonly reload: () => void;
  readonly showToast: ReturnType<typeof useUndoToast>['show'];
  /** A policy form's review flow (by policy id): told which field just saved, it may offer the next one. */
  readonly setSaveHook: (rowId: string, hook: SaveHook | null) => void;
  readonly restoredPolicyFields: ReadonlyMap<string, number>;
  save(field: ClientField, value: unknown, patch: Partial<ClientDetail>): Promise<Result>;
  /** A profile or quote field: the agent, or an admin in "ver como". */
  saveRow(target: RowTarget, field: string, raw: string): Promise<Result>;
}
const EditingContext = createContext<Editing | null>(null);

const COMMERCIAL: ReadonlySet<string> = new Set(['name', 'lines']);
const NAME_PARTS: ReadonlySet<string> = new Set(['first_names', 'last_name_1', 'last_name_2']);

function readPolicyField(detail: ClientDetail, edit: PolicyEdit): string | undefined {
  const policy: Record<string, unknown> | undefined = detail.portfolio?.policies.find(
    (row) => row.id === edit.target.id,
  );
  const value = policy?.[edit.field];
  if (value === null) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return undefined;
}

function rowCommit(target: Pick<RowTarget, 'entity' | 'id'>, viewAs: string | undefined) {
  return (input: { field: string; value: unknown; expectedUpdatedAt: string }) =>
    editFieldAction({
      entity: target.entity,
      id: target.id,
      field: input.field,
      raw: typeof input.value === 'string' ? input.value : '',
      expectedUpdatedAt: input.expectedUpdatedAt,
      ...(viewAs === undefined ? {} : { agentId: viewAs }),
    });
}

/** One editor per row, made on its first edit. The contact's own row also takes the commercial fields. */
function useRowEditors(detail: ClientDetail, viewAs: string | undefined): (t: RowTarget) => Editor {
  const [editors] = useState(() => {
    const own = rowCommit({ entity: 'contact', id: detail.id }, viewAs);
    const editor = createContactEditor(detail.updated_at, (input) =>
      COMMERCIAL.has(input.field) ? updateContactField(detail.id, input) : own(input),
    );
    return new Map<string, Editor>([[`contact:${detail.id}`, editor]]);
  });
  return (target) => {
    const key = `${target.entity}:${target.id}`;
    const found = editors.get(key);
    if (found !== undefined) return found;
    const editor = createContactEditor(target.updatedAt, rowCommit(target, viewAs));
    editors.set(key, editor);
    return editor;
  };
}

/** What the cached client gains from one saved field: the portfolio row and, for the person, the stamp. */
function savedPatch(
  now: ClientDetail,
  target: RowTarget,
  saved: { field: string; raw: string; updatedAt: string },
): Partial<ClientDetail> | null {
  const { field, raw, updatedAt } = saved;
  const def = fieldDef(target.entity, field);
  const parsed = def === undefined ? null : parseFieldValue(def, raw);
  if (parsed?.ok !== true || now.portfolio === null) return null;
  const portfolio = patchPortfolio(now.portfolio, {
    entity: target.entity,
    id: target.id,
    field,
    value: parsed.value,
    updatedAt,
  });
  const own = target.entity === 'contact' && target.id === now.id;
  if (!own) return { portfolio };
  const { person } = portfolio;
  if (!NAME_PARTS.has(field) || person.person_type === 'moral') {
    return field === 'phone'
      ? { portfolio, phone: person.phone, updated_at: updatedAt }
      : { portfolio, updated_at: updatedAt };
  }
  const name = [person.first_names, person.last_name_1, person.last_name_2]
    .map((part) => part?.trim() ?? '')
    .filter(Boolean)
    .join(' ');
  return { name, portfolio: { ...portfolio, person: { ...person, name } }, updated_at: updatedAt };
}

function Blocked({ onReload }: { onReload: () => void }): JSX.Element {
  return (
    <div
      role="alert"
      className="mb-4 flex items-center justify-between gap-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900"
    >
      No se guardó el último cambio.
      <button
        type="button"
        onClick={onReload}
        className="press inline-flex items-center gap-1.5 rounded-md px-2 py-1 font-medium hover:bg-amber-100"
      >
        <ReloadIcon />
        Recargar
      </button>
    </div>
  );
}

export function ContactEditing({
  detail,
  viewAs,
  onChange,
  onReload,
  children,
}: {
  detail: ClientDetail;
  viewAs?: string | undefined;
  onChange: (patch: Partial<ClientDetail>) => void;
  onReload: () => void;
  children: ReactNode;
}): JSX.Element {
  const [blocked, setBlocked] = useState(false);
  const [policyHistory] = useState(createPolicyEditHistory);
  const [restoredPolicyFields, setRestoredPolicyFields] = useState<ReadonlyMap<string, number>>(
    () => new Map(),
  );
  const toast = useUndoToast(8000);
  const saveHooks = useRef(new Map<string, SaveHook>());
  const reportSave = useSave();
  const latest = useRef({ detail, onChange });
  useEffect(() => {
    latest.current = { detail, onChange };
  }, [detail, onChange]);
  const editorFor = useRowEditors(detail, viewAs);
  const readOnly = !detail.canEditCommercial;
  const disabled = readOnly || blocked;
  function publish(patch: Partial<ClientDetail>): void {
    const current = latest.current;
    current.detail = { ...current.detail, ...patch };
    current.onChange(patch);
  }
  async function save(
    field: ClientField,
    value: unknown,
    patch: Partial<ClientDetail>,
  ): Promise<Result> {
    if (disabled) return { ok: false, error: 'Recarga la ficha para seguir guardando.' };
    const editor = editorFor({ entity: 'contact', id: detail.id, updatedAt: detail.updated_at });
    const result = await editor.save({ field, value });
    if (result.ok) publish({ ...patch, updated_at: result.updatedAt });
    else if (result.code !== 'invalid') {
      setBlocked(true);
      void redirectIfSignedOut();
    }
    return result;
  }
  async function persistRow({ target, field, raw }: PolicyEdit): Promise<Result> {
    if (blocked) return { ok: false, error: 'Recarga la ficha para seguir guardando.' };
    const result = await editorFor(target).save({ field, value: raw });
    if (!result.ok) {
      if (result.code !== 'invalid') {
        setBlocked(true);
        void redirectIfSignedOut();
      }
      return result;
    }
    const patch = savedPatch(latest.current.detail, target, {
      field,
      raw,
      updatedAt: result.updatedAt,
    });
    if (patch !== null) publish(patch);
    return { ok: true };
  }

  const policyIO = {
    read: (edit: PolicyEdit) => readPolicyField(latest.current.detail, edit),
    write: persistRow,
  };

  function undoPolicyEdit(expected?: SavedPolicyEdit): void {
    void reportSave(() =>
      policyHistory.undo(
        policyIO,
        (change) => {
          const key = policyEditKey(change.target.id, change.field);
          setRestoredPolicyFields((fields) => new Map(fields).set(key, (fields.get(key) ?? 0) + 1));
          toast.show('Cambio deshecho');
        },
        expected,
      ),
    );
  }

  const handlePolicyUndo = useEffectEvent((event: KeyboardEvent) => {
    if (
      event.defaultPrevented ||
      event.altKey ||
      event.shiftKey ||
      event.repeat ||
      (!event.ctrlKey && !event.metaKey) ||
      event.key.toLowerCase() !== 'z' ||
      !policyHistory.canUndo() ||
      blocked
    )
      return;
    const target = event.target;
    if (
      target instanceof HTMLElement &&
      target.closest('input, textarea, [contenteditable="true"]') !== null &&
      target.dataset['policyEditDirty'] !== 'false'
    )
      return;
    event.preventDefault();
    undoPolicyEdit();
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      handlePolicyUndo(event);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  function saveRow(target: RowTarget, field: string, raw: string): Promise<Result> {
    const def = target.entity === 'policy' ? fieldDef('policy', field) : undefined;
    const parsed = def === undefined ? undefined : parseFieldValue(def, raw);
    if (parsed?.ok !== true) return persistRow({ target, field, raw });
    const normalized = typeof parsed.value === 'object' ? raw : String(parsed.value);
    const value = parsed.value === null ? '' : normalized;
    return policyHistory.save({ target, field, raw: value }, policyIO, (change) => {
      const step = saveHooks.current.get(target.id)?.(field) ?? null;
      toast.show(
        step?.message ?? 'Cambio guardado',
        () => {
          undoPolicyEdit(change);
        },
        step?.next,
      );
    });
  }

  return (
    <EditingContext
      value={{
        readOnly,
        disabled,
        blocked,
        reload: onReload,
        save,
        saveRow,
        showToast: toast.show,
        setSaveHook: (rowId, hook) => {
          if (hook === null) saveHooks.current.delete(rowId);
          else saveHooks.current.set(rowId, hook);
        },
        restoredPolicyFields,
      }}
    >
      {blocked ? <Blocked onReload={onReload} /> : null}
      {children}
      <UndoToast notice={toast.notice} onUndo={toast.runUndo} onNext={toast.runNext} />
    </EditingContext>
  );
}
export function useContactEditing(): Editing {
  const context = use(EditingContext);
  if (context === null) throw new Error('Contact editing requires its panel context.');
  return context;
}
