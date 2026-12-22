'use client';

// Local browser persistence (IndexedDB) for in-progress policy & document uploads.
// Files stay on the agent's device until final confirmation, survive modal close / refresh,
// expire after 7 days, and are cleared on save, explicit discard, or sign-out.
import { useEffect, useState } from 'react';
import type { IneSide } from '@/lib/crm/document-extraction/ine-side';
import type { TextResult } from '@/lib/crm/document-extraction/ocr';
import type { ExistingClient, NewClientDraft } from '@/lib/crm/new-client';
import type { SourceData } from './draft';
import type { IntakeStep } from './intake-flow';
import type { Slot } from './use-document-reader';

const DB_NAME = 'crm-intake-drafts';
const DB_VERSION = 1;
const STORE_NAME = 'drafts';
export const DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface StoredFileRecord {
  readonly id: string;
  readonly slot: Slot;
  readonly file: File;
  readonly sides?: readonly IneSide[];
  readonly textResult?: TextResult;
}

export interface StoredPolicyWizardDraft {
  readonly version: 1;
  readonly key: string;
  readonly kind: 'policy-wizard';
  readonly updatedAt: number;
  readonly step: IntakeStep;
  readonly newPolicyHolder: boolean;
  readonly editors: Partial<Record<IntakeStep, boolean>>;
  readonly recipient?: ExistingClient | undefined;
  readonly manual: NewClientDraft;
  readonly documents: Partial<Record<Slot, SourceData | undefined>>;
  readonly vehicleSelections: Record<number, string>;
  readonly files: readonly StoredFileRecord[];
}

export interface StoredClientDialogDraft {
  readonly version: 1;
  readonly key: string;
  readonly kind: 'client-dialog';
  readonly updatedAt: number;
  readonly step: 'documentos' | 'revision';
  readonly manual: NewClientDraft;
  readonly documents: Partial<Record<Slot, SourceData | undefined>>;
  readonly vehicleSelections: Record<number, string>;
  readonly files: readonly StoredFileRecord[];
}

export type StoredIntakeDraft = StoredPolicyWizardDraft | StoredClientDialogDraft;

export function policyWizardDraftKey(scope: string): string {
  return `policy-wizard:${scope}`;
}

export function clientDialogDraftKey(
  scope: string,
  contactId: string,
  policyOnly: boolean,
): string {
  return `client-dialog:${scope}:${contactId}:${policyOnly ? 'policy' : 'docs'}`;
}

function hasValues(record: Readonly<Record<string, string>>): boolean {
  return Object.values(record).some((value) => value.trim() !== '');
}

export function hasManualProgress(manual: NewClientDraft): boolean {
  if (hasValues(manual.person)) return true;
  if (manual.phone.number.trim() !== '') return true;
  if (manual.policies.length > 1) return true;
  return manual.policies.some((item) => hasValues(item.fields) || hasValues(item.vehicle));
}

export function hasPolicyWizardProgress(input: {
  readonly step: IntakeStep;
  readonly newPolicyHolder: boolean;
  readonly recipient: ExistingClient | undefined;
  readonly manual: NewClientDraft;
  readonly documents: Partial<Record<Slot, SourceData | undefined>>;
  readonly files: readonly { readonly id: string }[];
}): boolean {
  return (
    input.files.length > 0 ||
    hasManualProgress(input.manual) ||
    input.step !== 'file' ||
    input.recipient !== undefined ||
    input.newPolicyHolder ||
    Object.values(input.documents).some((doc) => doc !== undefined)
  );
}

export function hasClientDialogProgress(input: {
  readonly step: 'documentos' | 'revision';
  readonly manual: NewClientDraft;
  readonly documents: Partial<Record<Slot, SourceData | undefined>>;
  readonly files: readonly { readonly id: string }[];
}): boolean {
  return (
    input.files.length > 0 ||
    hasManualProgress(input.manual) ||
    input.step !== 'documentos' ||
    Object.values(input.documents).some((doc) => doc !== undefined)
  );
}

export function isDraftFresh(updatedAt: number, now = Date.now()): boolean {
  return Number.isFinite(updatedAt) && updatedAt <= now + 60_000 && now - updatedAt <= DRAFT_TTL_MS;
}

const listeners = new Map<string, Set<() => void>>();

function notify(key?: string): void {
  if (key === undefined) {
    for (const set of listeners.values()) {
      for (const listener of set) listener();
    }
    return;
  }
  const set = listeners.get(key);
  if (set === undefined) return;
  for (const listener of set) listener();
}

export function subscribeIntakeDraft(key: string, listener: () => void): () => void {
  const existing = listeners.get(key) ?? new Set<() => void>();
  existing.add(listener);
  listeners.set(key, existing);
  return () => {
    const current = listeners.get(key);
    if (current === undefined) return;
    current.delete(listener);
    if (current.size === 0) listeners.delete(key);
  };
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise !== null) return dbPromise;
  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'key' });
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onclose = () => {
          dbPromise = null;
        };
        resolve(db);
      };
      request.onerror = () => {
        dbPromise = null;
        resolve(null);
      };
      request.onblocked = () => {
        dbPromise = null;
        resolve(null);
      };
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });
  return dbPromise;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isStoredPolicyWizardDraft(value: unknown): value is StoredPolicyWizardDraft {
  return (
    isRecord(value) &&
    value['version'] === 1 &&
    value['kind'] === 'policy-wizard' &&
    typeof value['key'] === 'string' &&
    typeof value['updatedAt'] === 'number' &&
    typeof value['step'] === 'string' &&
    typeof value['newPolicyHolder'] === 'boolean' &&
    Array.isArray(value['files'])
  );
}

function isStoredClientDialogDraft(value: unknown): value is StoredClientDialogDraft {
  return (
    isRecord(value) &&
    value['version'] === 1 &&
    value['kind'] === 'client-dialog' &&
    typeof value['key'] === 'string' &&
    typeof value['updatedAt'] === 'number' &&
    (value['step'] === 'documentos' || value['step'] === 'revision') &&
    Array.isArray(value['files'])
  );
}

async function readRawDraft(key: string): Promise<unknown> {
  const db = await openDb();
  if (db === null) return undefined;
  return new Promise<unknown>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(key);
    req.onsuccess = () => {
      resolve(req.result);
    };
    req.onerror = () => {
      reject(req.error ?? new Error('idb get failed'));
    };
  });
}

export async function loadPolicyWizardDraft(
  key: string,
  now = Date.now(),
): Promise<StoredPolicyWizardDraft | null> {
  try {
    const record = await readRawDraft(key);
    if (record === undefined) return null;
    if (!isStoredPolicyWizardDraft(record) || !isDraftFresh(record.updatedAt, now)) {
      await deleteIntakeDraft(key);
      return null;
    }
    return record;
  } catch {
    return null;
  }
}

export async function loadClientDialogDraft(
  key: string,
  now = Date.now(),
): Promise<StoredClientDialogDraft | null> {
  try {
    const record = await readRawDraft(key);
    if (record === undefined) return null;
    if (!isStoredClientDialogDraft(record) || !isDraftFresh(record.updatedAt, now)) {
      await deleteIntakeDraft(key);
      return null;
    }
    return record;
  } catch {
    return null;
  }
}

export async function saveIntakeDraft(draft: StoredIntakeDraft): Promise<void> {
  const db = await openDb();
  if (db === null) return;
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(draft);
      tx.oncomplete = () => {
        resolve();
      };
      tx.onerror = () => {
        reject(tx.error ?? new Error('idb put failed'));
      };
      tx.onabort = () => {
        reject(tx.error ?? new Error('idb put aborted'));
      };
    });
    notify(draft.key);
  } catch {
    // Private browsing or storage quota exceeded: degrade silently to in-memory state.
  }
}

export async function deleteIntakeDraft(key: string): Promise<void> {
  const db = await openDb();
  if (db === null) return;
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => {
        resolve();
      };
      tx.onerror = () => {
        reject(tx.error ?? new Error('idb delete failed'));
      };
    });
    notify(key);
  } catch {
    // Ignore cleanup errors when IndexedDB is unavailable.
  }
}

export async function clearAllIntakeDrafts(): Promise<void> {
  const db = await openDb();
  if (db === null) return;
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => {
        resolve();
      };
      tx.onerror = () => {
        reject(tx.error ?? new Error('idb clear failed'));
      };
    });
    notify();
  } catch {
    // Ignore cleanup errors when IndexedDB is unavailable.
  }
}

export function useHasIntakeDraft(
  key: string | undefined,
  kind: StoredIntakeDraft['kind'],
): boolean {
  const [status, setStatus] = useState<{ readonly key: string; readonly exists: boolean }>();
  useEffect(() => {
    if (key === undefined) return;
    let live = true;
    const check = (): void => {
      const loader =
        kind === 'policy-wizard' ? loadPolicyWizardDraft(key) : loadClientDialogDraft(key);
      void loader.then((draft) => {
        if (live) setStatus({ key, exists: draft !== null });
      });
    };
    check();
    const unsubscribe = subscribeIntakeDraft(key, check);
    return () => {
      live = false;
      unsubscribe();
    };
  }, [key, kind]);
  return key !== undefined && status?.key === key && status.exists;
}
