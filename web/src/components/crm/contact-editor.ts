import type { ClientField } from '@/lib/crm/field';

type Result = { ok: true; updatedAt: string } | { ok: false; error: string; code?: string };
interface Change {
  readonly field: ClientField;
  readonly value: unknown;
}
type Commit = (input: Change & { expectedUpdatedAt: string }) => Promise<Result>;

/** One queue and one CAS stamp for all administrative edits in a contact panel. */
export function createContactEditor(
  initialStamp: string,
  commit: Commit,
): { save(change: Change): Promise<Result> } {
  let stamp = initialStamp;
  let blocked = false;
  let tail = Promise.resolve();
  function save(change: Change): Promise<Result> {
    const request = tail.then(async (): Promise<Result> => {
      if (blocked)
        return {
          ok: false,
          error: 'Actualiza el contacto antes de volver a guardar.',
          code: 'conflict',
        };
      try {
        const result = await commit({ ...change, expectedUpdatedAt: stamp });
        if (result.ok) stamp = result.updatedAt;
        else if (result.code !== 'invalid') blocked = true;
        return result;
      } catch {
        blocked = true;
        return {
          ok: false,
          error: 'No se pudo confirmar el guardado. Actualiza antes de repetir.',
          code: 'uncertain',
        };
      }
    });
    tail = request.then(() => undefined);
    return request;
  }
  return { save };
}
