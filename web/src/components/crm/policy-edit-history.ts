import type { RowTarget } from './contact-editing';

type Result = { ok: true } | { ok: false; error: string };

export interface PolicyEdit {
  readonly target: RowTarget;
  readonly field: string;
  readonly raw: string;
}

export interface SavedPolicyEdit extends PolicyEdit {
  readonly previous: string;
}

interface PolicyEditIO {
  read(edit: PolicyEdit): string | undefined;
  write(edit: PolicyEdit): Promise<Result>;
}

interface PolicyEditHistory {
  save(
    edit: PolicyEdit,
    io: PolicyEditIO,
    onSaved: (change: SavedPolicyEdit) => void,
  ): Promise<Result>;
  undo(
    io: PolicyEditIO,
    onRestored: (change: SavedPolicyEdit) => void,
    expected?: SavedPolicyEdit,
  ): Promise<Result>;
  canUndo(): boolean;
}

export function policyEditKey(policyId: string, field: string): string {
  return `${policyId}:${field}`;
}

/** Serialize writes and undo so each entry captures the previous confirmed value. */
export function createPolicyEditHistory(): PolicyEditHistory {
  const entries: SavedPolicyEdit[] = [];
  let tail = Promise.resolve();
  let pendingSaves = 0;

  function enqueue(operation: () => Promise<Result>): Promise<Result> {
    const request = tail.then(operation);
    tail = request.then(
      () => undefined,
      () => undefined,
    );
    return request;
  }

  function save(
    edit: PolicyEdit,
    io: PolicyEditIO,
    onSaved: (change: SavedPolicyEdit) => void,
  ): Promise<Result> {
    pendingSaves += 1;
    return enqueue(async () => {
      try {
        const previous = io.read(edit);
        if (previous === edit.raw) return { ok: true };
        const result = await io.write(edit);
        if (result.ok && previous !== undefined) {
          const change = { ...edit, previous };
          entries.push(change);
          onSaved(change);
        }
        return result;
      } finally {
        pendingSaves -= 1;
      }
    });
  }

  function undo(
    io: PolicyEditIO,
    onRestored: (change: SavedPolicyEdit) => void,
    expected?: SavedPolicyEdit,
  ): Promise<Result> {
    return enqueue(async () => {
      const change = entries.at(-1);
      if (change === undefined || (expected !== undefined && change !== expected))
        return { ok: true };
      if (io.read(change) !== change.raw)
        return { ok: false, error: 'El campo cambió desde que lo guardaste.' };

      const result = await io.write({ ...change, raw: change.previous });
      if (result.ok) {
        entries.pop();
        onRestored(change);
      }
      return result;
    });
  }

  return { save, undo, canUndo: () => entries.length > 0 || pendingSaves > 0 };
}
