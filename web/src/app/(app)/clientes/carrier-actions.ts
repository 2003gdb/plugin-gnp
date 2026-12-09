'use server';

// Server actions for Momento 2 carrier tracking: upload rollback, follow-up snooze toggles,
// and inline E.164 phone capture. Logs carry only operational codes and IDs, never PII.
import { uuidSchema } from '@insurance-agent-platform/contracts';
import { z } from 'zod';
import { normalizePhoneE164, toWhatsAppUrlDigits } from '@/lib/carrier-import/phone';
import { addCalendarDays, mexicoToday } from '@/lib/crm/carrier-status';
import { actorFor } from '@/lib/crm/portfolio-actor';
import { createAdminClient } from '@/lib/supabase/admin';
import { nullableRpc } from '@/lib/supabase/nullable-rpc';
import { logger } from '@/platform/logger';

const uploadIdsSchema = z.array(uuidSchema).min(1).max(20);

const rollbackRpcSchema = z.object({
  rolled_back: z.boolean(),
  upload_id: z.string(),
  deleted_policies: z.number().int().nonnegative(),
  deleted_contacts: z.number().int().nonnegative(),
});

export type RollbackUploadsResult =
  | {
      readonly ok: true;
      readonly rolledBackCount: number;
      readonly deletedPolicies: number;
      readonly deletedContacts: number;
    }
  | {
      readonly ok: false;
      readonly code: 'denied' | 'invalid' | 'error';
      readonly error: string;
    };

/** Rolls back one or more carrier uploads for the authenticated agent (or admin "ver como"). */
export async function rollbackCarrierUploadsAction(
  uploadIds: string[],
  agentId?: string,
): Promise<RollbackUploadsResult> {
  const who = await actorFor(agentId, 'write');
  if (who === null) {
    return { ok: false, code: 'denied', error: 'No tienes permiso para deshacer esta carga.' };
  }
  const parsedIds = uploadIdsSchema.safeParse(uploadIds);
  if (!parsedIds.success) {
    return { ok: false, code: 'invalid', error: 'Carga no válida.' };
  }

  const db = createAdminClient();
  let rolledBackCount = 0;
  let deletedPolicies = 0;
  let deletedContacts = 0;

  for (const uploadId of [...parsedIds.data].reverse()) {
    const { data, error } = await db.rpc('rollback_carrier_upload', {
      p_agent: who.agent,
      p_actor: who.actor,
      p_upload_id: uploadId,
    });
    if (error !== null) {
      logger.error('carrier_upload_rollback_failed', { agent: who.agent, code: error.code });
      return {
        ok: false,
        code: 'error',
        error: 'No se pudo deshacer la carga. Intenta de nuevo.',
      };
    }
    const result = rollbackRpcSchema.safeParse(data);
    if (result.success && result.data.rolled_back) {
      rolledBackCount += 1;
      deletedPolicies += result.data.deleted_policies;
      deletedContacts += result.data.deleted_contacts;
    }
  }

  logger.info('carrier_uploads_rolled_back', {
    agent: who.agent,
    actor: who.actor,
    rolledBackCount,
    deletedPolicies,
    deletedContacts,
  });

  return { ok: true, rolledBackCount, deletedPolicies, deletedContacts };
}

const toggleFollowupSchema = z.object({
  contactId: uuidSchema,
  policyId: uuidSchema.nullable().optional(),
  itemKey: z.string().trim().min(1).max(160),
  reason: z.string().trim().min(1).max(80),
  done: z.boolean(),
  snoozeDays: z.number().int().min(1).max(60).optional(),
  note: z.string().trim().max(500).nullable().optional(),
  agentId: z.string().optional(),
});

const followupRpcSchema = z.object({
  ok: z.boolean(),
  done: z.boolean(),
  item_key: z.string(),
  contacted_at: z.string().nullable().optional(),
  snooze_until: z.string().nullable().optional(),
});

export interface ToggleFollowupInput {
  readonly contactId: string;
  readonly policyId?: string | null | undefined;
  readonly itemKey: string;
  readonly reason: string;
  readonly done: boolean;
  readonly snoozeDays?: number | undefined;
  readonly note?: string | null | undefined;
  readonly agentId?: string | undefined;
}

export type ToggleFollowupResult =
  | {
      readonly ok: true;
      readonly done: boolean;
      readonly itemKey: string;
      readonly contactedAt: string | null;
      readonly snoozeUntil: string | null;
    }
  | {
      readonly ok: false;
      readonly code: 'denied' | 'invalid' | 'error';
      readonly error: string;
    };

function parseFollowupRpcResult(agentId: string, data: unknown): ToggleFollowupResult {
  const result = followupRpcSchema.safeParse(data);
  if (!result.success || !result.data.ok) {
    logger.error('client_followup_result_invalid', { agent: agentId });
    return {
      ok: false,
      code: 'error',
      error: 'No se pudo guardar el seguimiento. Intenta de nuevo.',
    };
  }
  return {
    ok: true,
    done: result.data.done,
    itemKey: result.data.item_key,
    contactedAt: result.data.contacted_at ?? null,
    snoozeUntil: result.data.snooze_until ?? null,
  };
}

/** Marks a Momento 2 attention item as contacted (snoozed in Mexico City time) or undoes it. */
export async function toggleFollowupAction(
  input: ToggleFollowupInput,
): Promise<ToggleFollowupResult> {
  const who = await actorFor(input.agentId, 'write');
  if (who === null) {
    return {
      ok: false,
      code: 'denied',
      error: 'No tienes permiso para actualizar este seguimiento.',
    };
  }
  const parsed = toggleFollowupSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, code: 'invalid', error: 'Datos de seguimiento no válidos.' };
  }

  const snoozeUntil = addCalendarDays(mexicoToday(), parsed.data.snoozeDays ?? 3);
  const { data, error } = await nullableRpc(createAdminClient(), 'toggle_client_followup', {
    p_agent: who.agent,
    p_actor: who.actor,
    p_contact_id: parsed.data.contactId,
    p_policy_id: parsed.data.policyId ?? null,
    p_item_key: parsed.data.itemKey,
    p_reason: parsed.data.reason,
    p_done: parsed.data.done,
    p_snooze_until: snoozeUntil,
    p_note: parsed.data.note ?? null,
  });

  if (error !== null) {
    logger.error('client_followup_toggle_failed', { agent: who.agent, code: error.code });
    return {
      ok: false,
      code: 'error',
      error: 'No se pudo guardar el seguimiento. Intenta de nuevo.',
    };
  }

  const outcome = parseFollowupRpcResult(who.agent, data);
  if (outcome.ok) {
    logger.info('client_followup_toggled', {
      agent: who.agent,
      actor: who.actor,
      done: outcome.done,
    });
  }
  return outcome;
}

const quickSavePhoneSchema = z.object({
  contactId: uuidSchema,
  rawPhone: z.string().trim().min(1).max(40),
  defaultCountryCode: z.string().trim().max(5).optional(),
  agentId: z.string().optional(),
});

const setPhoneRpcSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), phone: z.string() }),
  z.object({
    ok: z.literal(false),
    code: z.enum(['invalid_phone', 'duplicate_phone']),
    conflict_contact_id: z.string().optional(),
  }),
]);

export type QuickSavePhoneCode =
  'invalid_phone' | 'missing_area_code' | 'duplicate_phone' | 'error';

export type QuickSavePhoneResult =
  | { readonly ok: true; readonly phone: string; readonly waDigits: string }
  | { readonly ok: false; readonly code: QuickSavePhoneCode };

/** Validates and saves an E.164 phone number on a contact, checking agent-scoped duplicates. */
export async function quickSavePhoneAction(input: {
  readonly contactId: string;
  readonly rawPhone: string;
  readonly defaultCountryCode?: string | undefined;
  readonly agentId?: string | undefined;
}): Promise<QuickSavePhoneResult> {
  const who = await actorFor(input.agentId, 'write');
  if (who === null) return { ok: false, code: 'error' };

  const shape = quickSavePhoneSchema.safeParse(input);
  if (!shape.success) return { ok: false, code: 'invalid_phone' };

  const normalized = normalizePhoneE164(
    shape.data.rawPhone,
    shape.data.defaultCountryCode ?? '+52',
  );
  if (!normalized.ok) {
    return {
      ok: false,
      code: normalized.code === 'missing_area_code' ? 'missing_area_code' : 'invalid_phone',
    };
  }

  const { data, error } = await createAdminClient().rpc('set_contact_phone', {
    p_agent: who.agent,
    p_actor: who.actor,
    p_contact_id: shape.data.contactId,
    p_phone: normalized.value,
  });

  if (error !== null) {
    logger.error('contact_phone_save_failed', { agent: who.agent, code: error.code });
    return { ok: false, code: 'error' };
  }

  const rpc = setPhoneRpcSchema.safeParse(data);
  if (!rpc.success) {
    logger.error('contact_phone_result_invalid', { agent: who.agent });
    return { ok: false, code: 'error' };
  }

  if (!rpc.data.ok) {
    return { ok: false, code: rpc.data.code };
  }

  logger.info('contact_phone_saved', { agent: who.agent, actor: who.actor });
  return {
    ok: true,
    phone: rpc.data.phone,
    waDigits: toWhatsAppUrlDigits(rpc.data.phone),
  };
}
