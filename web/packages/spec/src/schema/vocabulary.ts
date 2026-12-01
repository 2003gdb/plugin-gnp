// The closed sets of values of the spec, as enums: they give the literal types for exhaustive switches
// (coding standards, section 4.2, rule 4). A value the spec adds makes validation fail, and the code that
// switches over the set handles it in the same PR. Where the export also lists a set, references.ts checks
// that the enum and the list match both ways, so the spec stays the source (section 5, rule 10). Read from
// spec/ on 2026-11-10.
import { z } from 'zod';

/** «Siguiente estado» of a class and «Salida» of a handler: turn.exit_ranking and turn.marking_exits. */
export const nextStateSchema = z.enum([
  'SINIESTRO',
  'HUMANO',
  'CERRAR',
  'PAUSAR',
  'REPETIR',
  'NEXT_MISSING',
  'REVISION',
]);
export type NextState = z.infer<typeof nextStateSchema>;

/** «Tipo» of a question. */
export const questionTypeSchema = z.enum([
  'enum',
  'objeto',
  'documento',
  'multiselect',
  'enum_y_texto',
  'texto',
  'numero_rango',
  'importe_o_preferencia',
  'importe_periodo',
  'email',
  'fecha_intencion',
  'identificador',
  'estado',
]);
export type QuestionType = z.infer<typeof questionTypeSchema>;

/** «Contexto» of a question: whose data it asks for (engine design, section 3.4). */
export const questionContextSchema = z.enum([
  'contacto',
  'solicitud',
  'vehiculo',
  'persona',
  'conductor_principal',
  'conductor_adicional[]',
  'conductor_requerido',
  'sujeto_definido_por_proveedor',
  'contratante',
  'titular_beneficio',
  'rol_solicitado',
]);
export type QuestionContext = z.infer<typeof questionContextSchema>;

/** Contexts of a plugin field: those of the questions, and the offer of each carrier. */
export const fieldContextSchema = z.enum([
  ...questionContextSchema.options,
  'oferta_por_aseguradora',
]);
export type FieldContext = z.infer<typeof fieldContextSchema>;

/** «Estado» of a handler of spec/exceptions.md, one per handler. */
export const handlerStatusSchema = z.enum([
  'UNKNOWN',
  'REFUSED',
  'AMBIGUOUS',
  'PARTIAL',
  'MULTI_SLOT',
  'CONFLICT',
  'INVALID',
  'CORRECTION',
  'OTHER',
  'HANDOFF',
  'AUDIO',
  'DOCUMENT',
  'COVERAGE_Q',
  'PRICE_Q',
  'PRICE_ONLY',
  'FRICTION',
  'PAUSE',
  'RESUME',
  'EMERGENCY',
  'MISREPRESENTATION',
  'SENSITIVE_EXTRA',
  'DATA_RIGHTS',
  'THIRD_PARTY',
  'TECH_FAILURE',
  'EXPERTISE',
  'UNTRUSTED_INSTRUCTION',
]);
export type HandlerStatus = z.infer<typeof handlerStatusSchema>;

/** «Alcance» of a handler. */
export const handlerScopeSchema = z.enum(['question', 'event', 'conversation']);
export type HandlerScope = z.infer<typeof handlerScopeSchema>;

/** field_statuses of spec/engine-and-states.md: the state of each fact. */
export const fieldStatusSchema = z.enum([
  'UNASKED',
  'DECLARED',
  'EXTRACTED_UNCONFIRMED',
  'CONFIRMED_BY_CUSTOMER',
  'VERIFIED_BY_PROVIDER',
  'UNKNOWN',
  'REFUSED',
  'NOT_APPLICABLE',
  'CONFLICT',
  'PENDING_HUMAN',
]);
export type FieldStatus = z.infer<typeof fieldStatusSchema>;

/** A status of a fact or of a handler: what scripts/spec_parameters.py accepts as «status». */
export const statusSchema = z.union([fieldStatusSchema, handlerStatusSchema]);
export type Status = z.infer<typeof statusSchema>;

/** What review.triggers accepts: an exit or a status. */
export const reviewTriggerSchema = z.union([nextStateSchema, statusSchema]);
export type ReviewTrigger = z.infer<typeof reviewTriggerSchema>;

/** readiness_states of spec/engine-and-states.md: the readiness of a carrier profile (R16). */
export const readinessStateSchema = z.enum([
  'PROFILE_NOT_VALIDATED',
  'DATA_PENDING',
  'HUMAN_REVIEW',
  'READY_TO_QUOTE',
  'QUOTED',
  'NOT_COMPATIBLE_WITH_THIS_PRODUCT',
]);
export type ReadinessState = z.infer<typeof readinessStateSchema>;

/** The stages of the conversation (R22): capture.stage and issuance.stage, and «etapa = …». */
export const stageSchema = z.enum(['captacion', 'emision']);
export type Stage = z.infer<typeof stageSchema>;

/** The roles of a person (R15): subjects.roles. */
export const roleSchema = z.enum([
  'contacto',
  'conductor',
  'propietario',
  'contratante',
  'pagador',
  'beneficiario_preferente',
]);
export type Role = z.infer<typeof roleSchema>;

/** The inbox notices of simulator/test-contract.md (NOTICE_KINDS of scripts/spec_parameters.py). */
export const noticeKindSchema = z.enum([
  'customer_message',
  'contact_correction',
  'correction',
  'data_rights',
  'urgent',
  'consent_pending',
  'sensitive_data',
  'window_closed',
  'reply_not_sent',
  'event_failed',
  'reply_unconfirmed',
  'identity_unresolved',
]);
export type NoticeKind = z.infer<typeof noticeKindSchema>;
