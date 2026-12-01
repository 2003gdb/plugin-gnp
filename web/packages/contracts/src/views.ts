// One row of each view of portal_api, as the Data API returns it (portal contract, section 1.2). The
// SQL of the views is task 2.D; the names and types here are the ones agreed for it. Rows are parsed
// with z.object, which drops a column it does not know: a column added to a view does not break the
// portal. The values of the engine's states are checked against its types in the tests.
import {
  classCodeSchema,
  fieldNameSchema,
  fieldStatusSchema,
  noticeKindSchema,
  profileIdSchema,
  questionIdSchema,
  readinessStateSchema,
  roleSchema,
  stageSchema,
} from '@insurance-agent-platform/spec';
import { z } from 'zod';
import {
  actionRejectionReasonSchema,
  actionStatusSchema,
  paymentFrequencySchema,
  portalActionKindSchema,
  proposalOptionLimits,
  policyPartyRoleSchema,
  policyStatusSchema,
} from './actions.ts';
import { agentMarkersSchema, configuredTemplatesSchema } from './agent-configuration.ts';
import { calendarDateSchema, countSchema, instantSchema, uuidSchema } from './shared.ts';

/** Every view carries the tenant and, unless it says otherwise, the conversation. */
const conversationRow = { tenant_id: uuidSchema, conversation_id: uuidSchema };

// --- conversation_status ---------------------------------------------------------------------------

/** `Situation['kind']` of the engine (state.ts). */
export const situationSchema = z.enum([
  'not_started',
  'awaiting_customer',
  'paused',
  'with_agent',
  'awaiting_carrier',
  'ended',
]);
export type SituationKind = z.infer<typeof situationSchema>;

/** Why the case waits with César (`with_agent`). */
export const withAgentReasonSchema = z.enum(['capture_finished', 'proposal_not_accepted']);

/** How the conversation ended: turn.ending_exits of the spec. */
export const endReasonSchema = z.enum(['HUMANO', 'SINIESTRO', 'CERRAR']);

/** The confirmation of the summary (Q35): none, valid, or void after a correction (R23). */
export const confirmationSchema = z.enum(['none', 'valid', 'void']);

/**
 * The stages of Carlos's CRM, derived from the state of the engine (section 1.4). `requiere_agente` is
 * the sixth we propose; whether it stays is P-30.
 */
export const crmStageSchema = z.enum([
  'nuevo',
  'en_proceso',
  'listo',
  'cotizado',
  'cerrado',
  'requiere_agente',
]);
export type CrmStage = z.infer<typeof crmStageSchema>;

export const conversationStatusRowSchema = z.object({
  ...conversationRow,
  situation: situationSchema,
  /** Only with `with_agent`. */
  with_agent_reason: withAgentReasonSchema.nullable(),
  /** Only with `ended`. */
  end_reason: endReasonSchema.nullable(),
  stage: stageSchema,
  agent_talking: z.boolean(),
  /** A correction changed the quote while César wrote; false without agent_talking (R23). */
  back_to_capture_on_release: z.boolean(),
  awaiting_questions: z.array(questionIdSchema),
  confirmation: confirmationSchema,
  review: z.boolean(),
  /**
   * Personal data: shown, never stored in the browser (section 1.2, notes). Null when WhatsApp sends
   * the customer's BSUID without a phone number (ADR 0009).
   */
  customer_whatsapp: z.string().nullable(),
  last_customer_message_at: instantSchema.nullable(),
  service_window_open_until: instantSchema.nullable(),
  last_turn: countSchema,
  updated_at: instantSchema,
  /** The assistant of this conversation is on (`assistantEnabled`, CH3-46; section 2.4). */
  assistant_enabled: z.boolean(),
  /** CH3-79: the privacy gate still requires acceptance; not proof of legal approval. */
  consent_pending: z.boolean(),
  /** CH3-79: a refusal with data prevents automatic use, even after earlier acceptance. */
  consent_refused: z.boolean(),
  crm_stage: crmStageSchema,
});
export type ConversationStatusRow = z.infer<typeof conversationStatusRowSchema>;

// --- agent_settings ---------------------------------------------------------------------------------

/**
 * The configuration of the agent (section 2.4). It has tenant_id and no conversation_id, and always
 * one row: the tenant's, with the assistant on until César switches it off.
 */
export const agentSettingsRowSchema = z.object({
  tenant_id: uuidSchema,
  assistant_enabled: z.boolean(),
  /** Null while it was never changed. */
  assistant_changed_at: instantSchema.nullable(),
  assistant_changed_by_user_id: uuidSchema.nullable(),
});
export type AgentSettingsRow = z.infer<typeof agentSettingsRowSchema>;

// --- agent_configuration -----------------------------------------------------------------------------

/**
 * The agent's configuration, its last version: the values of the markers and the templates. It has
 * tenant_id and no conversation_id, and no row until the agent sets it for the first time.
 */
export const agentConfigurationRowSchema = z.object({
  tenant_id: uuidSchema,
  version: z.int().positive(),
  markers: agentMarkersSchema,
  templates: configuredTemplatesSchema,
  created_by_user_id: uuidSchema,
  created_at: instantSchema,
});
export type AgentConfigurationRow = z.infer<typeof agentConfigurationRowSchema>;

// --- case_file_facts and case_file_fact_versions ------------------------------------------------------

export const subjectKindSchema = z.enum(['request', 'person', 'vehicle']);

/** The seven field_statuses the engine writes: UNASKED, CONFLICT and PENDING_HUMAN never reach a fact. */
export const factStatusSchema = fieldStatusSchema.exclude(['UNASKED', 'CONFLICT', 'PENDING_HUMAN']);

/** `FactSource['kind']` of the engine (facts.ts). */
export const factSourceKindSchema = z.enum(['customer_message', 'document', 'system', 'engine']);
/** Only with `system`. */
export const factSourceOriginSchema = z.enum(['catalog', 'carrier', 'agent']);
/** Only with `engine`. */
export const factSourceReasonSchema = z.enum([
  'new_proposal',
  'back_to_capture',
  'not_applicable',
  'ambiguous_absence',
]);

const factColumns = {
  ...conversationRow,
  fact_id: uuidSchema,
  subject_kind: subjectKindSchema,
  subject_id: uuidSchema,
  /** Only for a person; empty for the request and a vehicle (R15). */
  roles: z.array(roleSchema),
  field: fieldNameSchema,
  source_kind: factSourceKindSchema,
  source_origin: factSourceOriginSchema.nullable(),
  source_reason: factSourceReasonSchema.nullable(),
  /**
   * The group of customer messages the fact came from: with D-09 a burst of messages is one turn
   * (CH3-49). Null when the source is neither a message nor a document. conversation_messages.group_id
   * links it to its messages.
   */
  source_group_id: uuidSchema.nullable(),
  source_document_id: uuidSchema.nullable(),
  question_id: questionIdSchema.nullable(),
  version: z.int().positive(),
  recorded_at: instantSchema,
  confirmed_at: instantSchema.nullable(),
};

/**
 * The current value of each fact. A retracted fact has no current value and is not here. A fact that is
 * UNKNOWN, REFUSED or NOT_APPLICABLE (X01, X02, R07) is here, with no value: `RecordedValue` of the
 * engine has neither an original nor a normalized one for those.
 */
export const caseFileFactRowSchema = z.object({
  ...factColumns,
  /** Personal data (section 1.2, notes). Null with UNKNOWN, REFUSED or NOT_APPLICABLE. */
  value_original: z.string().nullable(),
  value_normalized: z.json().nullable(),
  status: factStatusSchema,
});
export type CaseFileFactRow = z.infer<typeof caseFileFactRowSchema>;

/**
 * Every version of each fact; they only grow (X08). A retraction has no value nor status. The last
 * version of each fact is the current one (`is_current`), also when it is a retraction: then the fact
 * was retracted.
 */
export const caseFileFactVersionRowSchema = z.object({
  ...factColumns,
  value_original: z.string().nullable(),
  value_normalized: z.json().nullable(),
  status: factStatusSchema.nullable(),
  is_current: z.boolean(),
  is_retraction: z.boolean(),
  /** Minimal excerpt (R20); phase 2. Personal data. */
  evidence_excerpt: z.string().nullable(),
});
export type CaseFileFactVersionRow = z.infer<typeof caseFileFactVersionRowSchema>;

// --- agent_notices ------------------------------------------------------------------------------------

/** The inbox: the notify_agent notices. Rows are only added. */
export const agentNoticeRowSchema = z.object({
  ...conversationRow,
  notice_id: uuidSchema,
  /** The notices of the spec, consent_pending (CH3-46) included. */
  kind: noticeKindSchema,
  question_id: questionIdSchema.nullable(),
  turn: countSchema,
  created_at: instantSchema,
  /**
   * The key of the part of a reply that did not go out (a question, a handler, a bot message or a
   * class), with window_closed and reply_not_sent, which the server leaves when it renders a turn: what
   * César has to send himself. Null for the notices of the engine.
   */
  part_key: z.string().min(1).nullable(),
  /**
   * CH3-73, identity_unresolved: what César has to resolve. Null for every other notice and for the
   * notices written before (optional too, so an older row without the columns still parses).
   * - field: the field of the held datum, or null when the held operation is a role;
   * - role: the role of the held operation, or null;
   * - candidate_subject_ids: the persons it could be, as the subject_id of case_file_facts (and of
   *   case_subjects, #139) in the same conversation; never empty. The customer's words are not here: they are the conversation's own
   *   message (conversation_messages).
   */
  field: fieldNameSchema.nullable().optional(),
  role: roleSchema.nullable().optional(),
  candidate_subject_ids: z.array(uuidSchema).min(1).nullable().optional(),
  /**
   * The group of customer messages the notice's turn processed (D-09): the customer's words are the
   * messages of conversation_messages with this group_id (all of them, when several came together; a
   * text erased for X21 has body_text null and redactions ['unspecified']). Null when the turn had no
   * customer messages, and in the notices written before.
   */
  group_id: uuidSchema.nullable().optional(),
});
export type AgentNoticeRow = z.infer<typeof agentNoticeRowSchema>;

// --- handoffs -----------------------------------------------------------------------------------------

/**
 * Why the case went to César: the stop, a proposal not accepted, or HUMANO (`HandOffReason` of the
 * engine, which hands off on no other exit).
 */
export const handoffReasonSchema = z.enum(['capture_finished', 'proposal_not_accepted', 'HUMANO']);

/**
 * A fact in handoff_minimum: a reference to the version César saw when the case reached him, read from
 * case_file_fact_versions. Never a copy of the value, so that the customer's data lives in one place
 * (P-12).
 */
export const handoffFactRefSchema = z.object({
  fact_id: uuidSchema,
  version: z.int().positive(),
});
export type HandoffFactRef = z.infer<typeof handoffFactRefSchema>;

/**
 * Each hand-off to César, with handoff_minimum (filled since part 4 of task 2.E). It carries no value of
 * the customer: the portal shows the values from case_file_facts and case_file_fact_versions.
 */
export const handoffRowSchema = z.object({
  ...conversationRow,
  handoff_id: uuidSchema,
  reason: handoffReasonSchema,
  turn: countSchema,
  created_at: instantSchema,
  /** Labels of what the case has and what it lacks, without values. */
  summary: z.string().nullable(),
  facts_and_sources: z.array(handoffFactRefSchema).nullable(),
  questions_not_to_repeat: z.array(questionIdSchema).nullable(),
  /** What a profile still needs (readiness `missing`): ids of questions and names of fields. */
  pending_fields: z.array(z.string()).nullable(),
  unvalidated_rules: z.array(z.string()).nullable(),
  responsible: z.string().nullable(),
});
export type HandoffRow = z.infer<typeof handoffRowSchema>;

// --- conversation_questions ---------------------------------------------------------------------------

/** `QuestionState['kind']` of the engine (state.ts). */
export const questionStateSchema = z.enum([
  'answered',
  'repeat',
  'paused',
  'UNKNOWN',
  'REFUSED',
  'OTHER',
  'PENDING_HUMAN',
  'NOT_APPLICABLE',
]);

/**
 * The state of each question that has one (R07): the only place where «in conflict» (X06) and «pending
 * César» (R11) show. A question with no row has neither a state nor an early answer.
 */
export const conversationQuestionRowSchema = z.object({
  ...conversationRow,
  question_id: questionIdSchema,
  /** Null when the question only has an early answer (X05). */
  state: questionStateSchema.nullable(),
  /** The classes of the answer or, with PENDING_HUMAN, of the last try. */
  classes: z.array(classCodeSchema),
  /** Only with NOT_APPLICABLE. */
  previous_state: questionStateSchema.nullable(),
  /** True with `answered` or a state of turn.answered_statuses (R07). */
  counts_as_answered: z.boolean(),
  /** X06 not resolved. */
  conflict: z.boolean(),
  /** R11; kept when the question is answered. */
  repeats: countSchema,
  /** What the customer said before the question applied (X05). */
  early_answer_classes: z.array(classCodeSchema),
});
export type ConversationQuestionRow = z.infer<typeof conversationQuestionRowSchema>;

// --- readiness_by_carrier -----------------------------------------------------------------------------

/** The readiness of each carrier profile (R16), from the last assessment. */
export const readinessByCarrierRowSchema = z.object({
  ...conversationRow,
  profile_id: profileIdSchema,
  state: readinessStateSchema,
  /** Null when the profile had no configuration; the state is then PROFILE_NOT_VALIDATED. */
  profile_version: z.string().nullable(),
  /** The questions and fields the profile still needs. */
  missing: z.array(z.string()),
  assessed_turn: countSchema,
  assessed_at: instantSchema,
});
export type ReadinessByCarrierRow = z.infer<typeof readinessByCarrierRowSchema>;

// --- case_subjects ------------------------------------------------------------------------------------

/**
 * A subject of a conversation (R15): the request, a person with its roles, or a vehicle. `subject_id` is
 * what capture_field names in its subject_id, and what case_file_facts and conversation_pending show.
 * A person is here as soon as the engine knows it, also before it has any datum.
 */
export const caseSubjectRowSchema = z.object({
  ...conversationRow,
  subject_id: uuidSchema,
  subject_kind: subjectKindSchema,
  /** Only a person has roles, and they only grow (X23). */
  roles: z.array(roleSchema),
});
export type CaseSubjectRow = z.infer<typeof caseSubjectRowSchema>;

// --- conversation_pending -----------------------------------------------------------------------------

/** A field a profile still lacks: on whom, with which role. */
export const pendingFieldSchema = z.object({
  field: fieldNameSchema,
  /** The role the field is asked for, such as `contratante`; null for a field without a role. */
  role: roleSchema.nullable(),
  /** The subject it lacks on (case_subjects.subject_id); null when nobody holds the role yet. */
  subject_id: uuidSchema.nullable(),
});
export type PendingField = z.infer<typeof pendingFieldSchema>;

/**
 * What each carrier profile still lacks (CRM-01, phase B), projected every turn from the engine's
 * pendingByProfile: the readiness the engine computes, also during the capture. One row per profile of
 * the spec, in its order. `questions` and `fields[].field` together are readiness `missing`.
 */
export const conversationPendingRowSchema = z.object({
  ...conversationRow,
  profile_id: profileIdSchema,
  /** The order of the profile in the spec, from 0. */
  position: z.int().min(0),
  /** False when the agent has not configured the profile or disabled it; the reason says which. */
  applies: z.boolean(),
  not_applying_reason: z.enum(['not_configured', 'disabled']).nullable(),
  state: readinessStateSchema,
  questions: z.array(questionIdSchema),
  fields: z.array(pendingFieldSchema),
  assessed_turn: countSchema,
});
export type ConversationPendingRow = z.infer<typeof conversationPendingRowSchema>;

// --- conversation_messages ----------------------------------------------------------------------------

export const messageDirectionSchema = z.enum(['inbound', 'outbound']);
export const messageAuthorSchema = z.enum(['customer', 'assistant', 'agent']);

/**
 * Where an outbound message is: pending and sending (our outbox), sent, delivered, read and failed
 * (WhatsApp's status webhooks), and unknown (a timeout with no answer, R24).
 */
export const deliveryStatusSchema = z.enum([
  'pending',
  'sending',
  'sent',
  'delivered',
  'read',
  'failed',
  'unknown',
]);
export type DeliveryStatus = z.infer<typeof deliveryStatusSchema>;

/** What X21 covers in a message of the customer (card, CVV, password, voter id), before it is stored. */
export const redactionSchema = z.enum([
  'card',
  'card_security_code',
  'password',
  'voter_id',
  'unspecified',
]);
export type Redaction = z.infer<typeof redactionSchema>;

/** The history of messages. */
export const conversationMessageRowSchema = z.object({
  ...conversationRow,
  message_id: uuidSchema,
  direction: messageDirectionSchema,
  author: messageAuthorSchema,
  /**
   * Personal data. Null for a message with no text (a file with no caption) or one X21 covered whole,
   * which then has `unspecified` in redactions. When X21 covers a part, each fragment is replaced by a
   * marker that redactSensitive (task 2.C) defines.
   */
  body_text: z.string().nullable(),
  /** What X21 covered in the message; empty when nothing was. */
  redactions: z.array(redactionSchema),
  /** The group of the turn (D-09, CH3-49); only of the customer's messages. */
  group_id: uuidSchema.nullable(),
  /** Only of the assistant; empty otherwise. */
  question_ids: z.array(questionIdSchema),
  template_name: z.string().nullable(),
  /** Null for an inbound message. */
  delivery_status: deliveryStatusSchema.nullable(),
  /** From the `errors` of a `failed` status. */
  error_code: z.string().nullable(),
  error_title: z.string().nullable(),
  created_at: instantSchema,
  status_at: instantSchema.nullable(),
  /** Only of César and the inbox. */
  sent_by_user_id: uuidSchema.nullable(),
});
export type ConversationMessageRow = z.infer<typeof conversationMessageRowSchema>;

// --- portal_actions -----------------------------------------------------------------------------------

/** The result of each action of section 2. */
export const portalActionRowSchema = z.object({
  tenant_id: uuidSchema,
  /**
   * Null for the actions of the agent: approve_carrier_profile, set_assistant_enabled,
   * set_agent_configuration and the portfolio's (register_policy, correct_policy, link_renewal).
   */
  conversation_id: uuidSchema.nullable(),
  action_id: uuidSchema,
  kind: portalActionKindSchema,
  status: actionStatusSchema,
  /** Only with `rejected`. */
  reason: actionRejectionReasonSchema.nullable(),
  created_by_user_id: uuidSchema,
  created_at: instantSchema,
  processed_at: instantSchema.nullable(),
});
export type PortalActionRow = z.infer<typeof portalActionRowSchema>;

// --- conversation_proposals ---------------------------------------------------------------------------

/**
 * An option of a registered proposal, as César sent it (register_proposal). `total_premium_cents` is
 * the premium of the whole policy term, SUPUESTO(SUP-05), never the amount of a receipt.
 */
export const proposalOptionRowSchema = z.object({
  /** Order in the action, from 1. */
  position: z.int().min(1).max(proposalOptionLimits.options),
  option_key: z.string(),
  label: z.string(),
  total_premium_cents: z.int().positive(),
  currency: z.literal('MXN'),
  payment_frequency: paymentFrequencySchema,
  document_id: uuidSchema.nullable(),
});
export type ProposalOptionRow = z.infer<typeof proposalOptionRowSchema>;

/**
 * Each proposal César registered in a conversation (OFFER-01, ADR 0017), one row per version. Only
 * what César registered: the customer's preferences stay in case_file_facts. An offer is not an
 * issuance nor a payment. Versions can have gaps, and which one the bot presents is the engine's
 * offer count, not the highest version here.
 */
export const conversationProposalRowSchema = z.object({
  ...conversationRow,
  version: z.int().positive(),
  /** Null when César did not say which carrier profile. */
  profile_id: profileIdSchema.nullable(),
  action_id: uuidSchema,
  /** The user of the JWT and the server's clock when the action arrived, never the body. */
  registered_by_user_id: uuidSchema,
  registered_at: instantSchema,
  options: z.array(proposalOptionRowSchema).min(1).max(proposalOptionLimits.options),
});
export type ConversationProposalRow = z.infer<typeof conversationProposalRowSchema>;

// --- The portfolio (POLICY-01, ADR 0019) ------------------------------------------------------------

/** The current version of a policy and the parts of its premium, as customer_policies and policy_versions show them. */
const policyVersionColumns = {
  tenant_id: uuidSchema,
  policy_id: uuidSchema,
  version: z.int().positive(),
  /** SUPUESTO(SUP-07). */
  status: policyStatusSchema,
  /** Text, never a number (F06); part of the version, so it may come later. */
  policy_number: z.string().nullable(),
  /** Calendar days, both ends of the term included, without the hour: SUPUESTO(SUP-08). */
  issued_on: calendarDateSchema.nullable(),
  coverage_start_on: calendarDateSchema.nullable(),
  coverage_end_on: calendarDateSchema.nullable(),
  product: z.string().nullable(),
  package: z.string().nullable(),
  /** The frequency contracted, not the customer's preference (Q21). */
  payment_frequency: paymentFrequencySchema.nullable(),
  net_premium_cents: z.int().min(0).nullable(),
  fees_cents: z.int().min(0).nullable(),
  surcharge_cents: z.int().min(0).nullable(),
  tax_cents: z.int().min(0).nullable(),
  total_premium_cents: z.int().positive().nullable(),
  currency: z.literal('MXN'),
  document_id: uuidSchema.nullable(),
  agent_key: z.string().nullable(),
  issuer_key: z.string().nullable(),
  /** What does not add up waits for a person, with its reason (F22, F23). */
  needs_review: z.boolean(),
  review_reason: z.string().nullable(),
  recorded_at: instantSchema,
};

/**
 * Each policy of the portfolio with its current version. The issued term is the carrier's; what the
 * customer wished (`desired_start_text`, solicitud.inicio_deseado) and what was offered
 * (`offered_term_text`, cotizaciones.vigencia_propuesta) are the current values of the request of its
 * conversation, as text, and never a date of the policy.
 */
export const customerPolicyRowSchema = z.object({
  ...policyVersionColumns,
  customer_id: uuidSchema,
  carrier: z.string(),
  origin: z.enum(['proposal', 'agent', 'import']),
  conversation_id: uuidSchema.nullable(),
  proposal_version: z.int().positive().nullable(),
  option_key: z.string().nullable(),
  import_sheet: z.string().nullable(),
  import_row: z.int().positive().nullable(),
  registered_by_user_id: uuidSchema,
  registered_at: instantSchema,
  /** The policy this one renews, when César confirmed it (link_renewal). */
  renews_policy_id: uuidSchema.nullable(),
  desired_start_text: z.string().nullable(),
  offered_term_text: z.string().nullable(),
});
export type CustomerPolicyRow = z.infer<typeof customerPolicyRowSchema>;

/** Every version of every policy; the highest is the current one (`is_current`). */
export const policyVersionRowSchema = z.object({
  ...policyVersionColumns,
  /** Who said it: César (agent) or an import. */
  source: z.enum(['agent', 'import']),
  recorded_by_user_id: uuidSchema,
  is_current: z.boolean(),
});
export type PolicyVersionRow = z.infer<typeof policyVersionRowSchema>;

/**
 * Where a policy and its conversation disagree on the issuance (R22): they are written apart
 * (ADR 0019). `policy_issued`: the policy is issued and the conversation does not say emitida.
 * `conversation_issued`: the conversation says emitida and none of its policies is issued; then
 * policy_id and policy_status are null.
 */
export const policyConsistencyRowSchema = z.object({
  ...conversationRow,
  policy_id: uuidSchema.nullable(),
  mismatch: z.enum(['policy_issued', 'conversation_issued']),
  policy_status: policyStatusSchema.nullable(),
  /** The current value of polizas.estado_confirmado of the conversation, if it has one. */
  conversation_status: z.string().nullable(),
});
export type PolicyConsistencyRow = z.infer<typeof policyConsistencyRowSchema>;

/**
 * The persons of the current version of each policy (POLICY-01, PR 4): a subject of its conversation
 * (`subject_id`, the id of portal_api.case_subjects) with the role it holds in the policy.
 * `holds_case_role` says whether that person also holds the role in the conversation (R15); it only
 * marks a disagreement, it never blocks.
 */
export const policyPartyRowSchema = z.object({
  tenant_id: uuidSchema,
  policy_id: uuidSchema,
  version: z.int().positive(),
  conversation_id: uuidSchema,
  subject_id: uuidSchema,
  role: policyPartyRoleSchema,
  holds_case_role: z.boolean(),
});
export type PolicyPartyRow = z.infer<typeof policyPartyRowSchema>;

/**
 * The vehicles of the current version of each policy (PR 4): a vehicle subject of its conversation, and
 * what the carrier confirmed for it as text, fixed in the version (F10). Each text may still be missing.
 */
export const policyVehicleRowSchema = z.object({
  tenant_id: uuidSchema,
  policy_id: uuidSchema,
  version: z.int().positive(),
  conversation_id: uuidSchema,
  subject_id: uuidSchema,
  vin: z.string().nullable(),
  plates: z.string().nullable(),
  engine_number: z.string().nullable(),
});
export type PolicyVehicleRow = z.infer<typeof policyVehicleRowSchema>;

// --- Receipts and payments (PAY-01, ADR 0020) --------------------------------------------------------

/**
 * Each receipt with its current version, and what the view computes, never stored: what is confirmed
 * and reported, what is outstanding, whether it is paid, partial or unpaid, and whether it is overdue
 * (today in America/Mexico_City, without a grace period until P-50). SUPUESTO(SUP-10).
 */
export const policyReceiptRowSchema = z.object({
  tenant_id: uuidSchema,
  receipt_id: uuidSchema,
  policy_id: uuidSchema,
  /** The carrier's text, never a number. */
  receipt_number: z.string().nullable(),
  sequence: z.int().positive().nullable(),
  sequence_total: z.int().positive().nullable(),
  origin: z.enum(['agent', 'import']),
  import_sheet: z.string().nullable(),
  import_row: z.int().positive().nullable(),
  registered_by_user_id: uuidSchema,
  registered_at: instantSchema,
  version: z.int().positive(),
  amount_cents: z.int().positive(),
  currency: z.literal('MXN'),
  due_on: calendarDateSchema.nullable(),
  period_start_on: calendarDateSchema.nullable(),
  period_end_on: calendarDateSchema.nullable(),
  status: z.enum(['vigente', 'cancelado']),
  document_id: uuidSchema.nullable(),
  needs_review: z.boolean(),
  review_reason: z.string().nullable(),
  recorded_at: instantSchema,
  confirmed_cents: z.int().min(0),
  reported_cents: z.int().min(0),
  outstanding_cents: z.int().min(0),
  payment_state: z.enum(['pagado', 'parcial', 'sin_pago']),
  overdue: z.boolean(),
});
export type PolicyReceiptRow = z.infer<typeof policyReceiptRowSchema>;

/** Every version of every payment; the highest is the current one. SUPUESTO(SUP-11). */
export const receiptPaymentRowSchema = z.object({
  tenant_id: uuidSchema,
  payment_id: uuidSchema,
  receipt_id: uuidSchema,
  version: z.int().positive(),
  amount_cents: z.int().positive(),
  currency: z.literal('MXN'),
  paid_on: calendarDateSchema.nullable(),
  /** As the source says it; never card data (R21). */
  method: z.string().nullable(),
  state: z.enum(['reportado', 'confirmado', 'rechazado']),
  reported_by: z.enum(['customer', 'agent', 'carrier']),
  source: z.enum(['agent', 'import']),
  document_id: uuidSchema.nullable(),
  needs_review: z.boolean(),
  review_reason: z.string().nullable(),
  recorded_by_user_id: uuidSchema,
  recorded_at: instantSchema,
  is_current: z.boolean(),
});
export type ReceiptPaymentRow = z.infer<typeof receiptPaymentRowSchema>;

/**
 * What does not add up in receipts and payments; it shows, it does not block. receipt_id is null for
 * the cases of a policy.
 */
export const receiptConsistencyRowSchema = z.object({
  tenant_id: uuidSchema,
  policy_id: uuidSchema,
  receipt_id: uuidSchema.nullable(),
  mismatch: z.enum([
    'issued_without_active_receipts',
    'total_unknown',
    'total_mismatch',
    'cancelled_policy_active_receipts',
    'overpaid',
    'paid_cancelled',
  ]),
  /** Null when the policy's total is unknown: unknown is not zero. */
  expected_cents: z.int().min(0).nullable(),
  actual_cents: z.int().min(0).nullable(),
});
export type ReceiptConsistencyRow = z.infer<typeof receiptConsistencyRowSchema>;

/**
 * Each commission with its current version, only for agent_owner until P-52 and P-53 (PAY-01, PR 4).
 * SUPUESTO(SUP-12): amount, base and rate are the source's; nothing is computed.
 */
export const policyCommissionRowSchema = z.object({
  tenant_id: uuidSchema,
  commission_id: uuidSchema,
  policy_id: uuidSchema,
  receipt_id: uuidSchema.nullable(),
  beneficiary: z.enum(['agente', 'promotor']),
  origin: z.enum(['agent', 'import']),
  import_sheet: z.string().nullable(),
  import_row: z.int().positive().nullable(),
  registered_by_user_id: uuidSchema,
  registered_at: instantSchema,
  version: z.int().positive(),
  amount_cents: z.int().positive(),
  currency: z.literal('MXN'),
  basis_cents: z.int().positive().nullable(),
  /** The rate as the source writes it; never applied. */
  rate_text: z.string().nullable(),
  settlement_status: z.enum(['pendiente', 'liquidada']),
  settled_on: calendarDateSchema.nullable(),
  source: z.enum(['agent', 'import']),
  document_id: uuidSchema.nullable(),
  needs_review: z.boolean(),
  review_reason: z.string().nullable(),
  recorded_at: instantSchema,
});
export type PolicyCommissionRow = z.infer<typeof policyCommissionRowSchema>;

// --- all the views ------------------------------------------------------------------------------------

/** B4: identifiers and provenance of an explicit association; never copies of a contact's values. */
export const legacyContactCaseRowSchema = z.object({
  ...conversationRow,
  legacy_contact_id: uuidSchema,
  customer_id: uuidSchema.nullable(),
  linked_by_user_id: uuidSchema,
  linked_at: instantSchema,
  action_id: uuidSchema,
});
export type LegacyContactCaseRow = z.infer<typeof legacyContactCaseRowSchema>;

/** The row schema of each view of portal_api, by view name. */
export const portalViewRowSchemas = {
  legacy_contact_cases: legacyContactCaseRowSchema,
  case_file_facts: caseFileFactRowSchema,
  case_file_fact_versions: caseFileFactVersionRowSchema,
  conversation_status: conversationStatusRowSchema,
  agent_settings: agentSettingsRowSchema,
  agent_configuration: agentConfigurationRowSchema,
  agent_notices: agentNoticeRowSchema,
  handoffs: handoffRowSchema,
  conversation_questions: conversationQuestionRowSchema,
  readiness_by_carrier: readinessByCarrierRowSchema,
  case_subjects: caseSubjectRowSchema,
  conversation_pending: conversationPendingRowSchema,
  conversation_messages: conversationMessageRowSchema,
  portal_actions: portalActionRowSchema,
  conversation_proposals: conversationProposalRowSchema,
  customer_policies: customerPolicyRowSchema,
  policy_versions: policyVersionRowSchema,
  policy_consistency: policyConsistencyRowSchema,
  policy_parties: policyPartyRowSchema,
  policy_vehicles: policyVehicleRowSchema,
  policy_receipts: policyReceiptRowSchema,
  receipt_payments: receiptPaymentRowSchema,
  receipt_consistency: receiptConsistencyRowSchema,
  policy_commissions: policyCommissionRowSchema,
} as const;
export type PortalViewName = keyof typeof portalViewRowSchemas;
export type PortalViewRow<View extends PortalViewName> = z.infer<
  (typeof portalViewRowSchemas)[View]
>;
