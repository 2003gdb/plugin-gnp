import { z } from 'zod';
import { fieldPatch, fieldSchema } from './field';

export type ContactFieldResult =
  | { ok: true; updatedAt: string }
  | {
      ok: false;
      error: string;
      code: 'invalid' | 'session' | 'forbidden' | 'missing' | 'conflict' | 'unavailable';
    };
export interface MetadataIdentity {
  readonly tenantId: string;
  readonly agentId: string;
  readonly role: string;
}
export interface MetadataWrite {
  readonly contactId: string;
  readonly tenantId: string;
  readonly expectedUpdatedAt: string;
  readonly patch: ReturnType<typeof fieldPatch>;
}
export type MetadataStored =
  { status: 'saved'; updatedAt: string } | { status: 'missing' | 'conflict' | 'unavailable' };
export interface MetadataPorts {
  /** Verified MFA identity and directory owner, never browser claims. */
  readonly identity: () => Promise<MetadataIdentity | null>;
  readonly compareAndSave: (write: MetadataWrite) => Promise<MetadataStored>;
}
const ERRORS = {
  invalid: 'Dato de agenda no válido. Los datos del expediente se corrigen en su caso.',
  session: 'Verifica tu sesión y el segundo factor para guardar.',
  forbidden: 'Tu cuenta no puede modificar esta agenda.',
  missing: 'No encontramos este contacto.',
  conflict: 'El contacto cambió. Recarga su ficha y revisa tu cambio antes de guardarlo.',
  unavailable: 'No se pudo guardar. Intenta de nuevo.',
} as const;
function failure(code: keyof typeof ERRORS): ContactFieldResult {
  return { ok: false, code, error: ERRORS[code] };
}
/** A frontend label is not authority to change a person's facts or a policy. */
export async function saveContactMetadata(
  contactId: unknown,
  input: unknown,
  ports: MetadataPorts,
): Promise<ContactFieldResult> {
  const id = z.uuid().safeParse(contactId);
  const field = fieldSchema.safeParse(input);
  if (!id.success || !field.success) return failure('invalid');
  const identity = await ports.identity();
  if (identity === null) return failure('session');
  if (identity.role !== 'agent_owner' || identity.agentId !== identity.tenantId)
    return failure('forbidden');
  const saved = await ports.compareAndSave({
    contactId: id.data,
    tenantId: identity.tenantId,
    expectedUpdatedAt: field.data.expectedUpdatedAt,
    patch: fieldPatch(field.data),
  });
  if (saved.status !== 'saved') return failure(saved.status);
  return { ok: true, updatedAt: saved.updatedAt };
}
