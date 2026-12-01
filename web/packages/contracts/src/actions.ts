// The actions of César that the portal sends to POST /portal/v1/actions (portal contract, sections 2.1,
// 2.2 and 2.4). Each body is strict: a key the contract does not list is refused, so tenant_id, the user
// and the time can never come from the body (section 2.1, «Del token, no del cuerpo»).
import { fieldNameSchema, profileIdSchema, roleSchema } from '@insurance-agent-platform/spec';
import { z } from 'zod';
import { agentMarkersSchema, configuredTemplatesSchema } from './agent-configuration.ts';
import {
  amountPattern,
  emailPattern,
  idPattern,
  internalInstructionPattern,
  longNumberPattern,
  placeholderPattern,
  timePattern,
} from './reply-text.ts';
import { calendarDateSchema, uuidSchema } from './shared.ts';

/** Our own cap on short labels and keys of an action. [propuesto] */
const SHORT_TEXT_MAX = 200;

/** WhatsApp's limit on the body of a text message: 4096 characters (Meta, text messages). */
export const AGENT_TEXT_MAX = 4096;

/** Our own caps on a template: its name, its language code and its parameters. [propuesto] */
const TEMPLATE_NAME_MAX = 512;
const TEMPLATE_PARAMETERS_MAX = 20;
const TEMPLATE_PARAMETER_MAX = 1024;

/** Our own cap on the options of a proposal. [propuesto] */
const PROPOSAL_OPTIONS_MAX = 10;

/** Our own cap on a value captured by César (capture_field). [propuesto] */
const CAPTURED_VALUE_MAX = 1000;

/** The largest version of a fact: engine.fact_versions.version is an integer of PostgreSQL. */
const FACT_VERSION_MAX = 2_147_483_647;

/** Our own caps on the key of an option, and on the endorsements and fields of a profile. [propuesto] */
const OPTION_KEY_MAX = 64;
const ENDORSEMENTS_MAX = 50;
const REQUIRED_FIELDS_MAX = 200;

const shortText = z.string().trim().min(1).max(SHORT_TEXT_MAX);

/**
 * The roles of the JWT (`app_role`, portal contract, section 4). The list is a proposal that César and
 * Carlos confirm (P-20).
 */
export const appRoleSchema = z.enum(['agent_owner', 'inbox_operator']);
export type AppRole = z.infer<typeof appRoleSchema>;

/** The key of an action and of a conversation: every action carries its own action_id (section 2.1). */
const conversationAction = { action_id: uuidSchema, conversation_id: uuidSchema };

/**
 * How often the customer pays the option: the classes of Q21 that are a frequency (anual, semestral,
 * trimestral, mensual). The contract did not list them; `comparar` and `msi` are preferences, not
 * frequencies. [propuesto]
 */
export const paymentFrequencySchema = z.enum(['anual', 'semestral', 'trimestral', 'mensual']);
export type PaymentFrequency = z.infer<typeof paymentFrequencySchema>;

/** One option of a registered proposal: the offer R17 and R31 require for any price the bot quotes. */
export const proposalOptionSchema = z.strictObject({
  option_key: z
    .string()
    .regex(/^[a-z0-9_-]+$/)
    .max(OPTION_KEY_MAX),
  /** For example «sencilla» or «completa» (P-08). */
  label: shortText,
  /** Money is integer cents with its currency (coding standards, section 4.3). */
  total_premium_cents: z.int().positive(),
  currency: z.literal('MXN'),
  payment_frequency: paymentFrequencySchema,
  document_id: uuidSchema.optional(),
});

/**
 * The limits of a proposal's options that engine.proposal_options repeats in its checks; an integration
 * test of the server inserts each limit and one past it, so both sides move together.
 */
export const proposalOptionLimits = {
  options: PROPOSAL_OPTIONS_MAX,
  optionKey: OPTION_KEY_MAX,
  label: SHORT_TEXT_MAX,
} as const;

/**
 * The codes of the rules of a proposal's options, in `errors[].message` of the 400 validation_failed
 * (problem.ts): stable, so the portal can tell them apart. Every label rule is a check of the output
 * validator (reply-text.ts) that would stop E07 if the label went into it (ADR 0017).
 */
export const proposalOptionIssues = {
  duplicateOptionKey: 'duplicate_option_key',
  placeholderInLabel: 'placeholder_in_label',
  instructionInLabel: 'instruction_in_label',
  amountInLabel: 'amount_in_label',
  timeInLabel: 'time_in_label',
  contactOrIdInLabel: 'contact_or_id_in_label',
} as const;
type ProposalOptionIssue = (typeof proposalOptionIssues)[keyof typeof proposalOptionIssues];

/** «MXN» before the digits, which amountPattern does not see: also an amount in a label. */
const currencyFirstPattern = /\bmxn\s?\$?\s?\d/iu;
const found = (text: string, pattern: RegExp): boolean => text.search(pattern) !== -1;

/**
 * The first rule of the output validator a label breaks, if any. The amount goes in
 * total_premium_cents only: a label with an amount that is not the registered total would stop E07 at
 * R17. Digits alone are fine («Plan 2»). What needs the spec or the extraction package (forbidden
 * promises, sensitive data) the server checks against the spec (`unsendable_label`).
 */
function labelIssue(label: string): ProposalOptionIssue | undefined {
  const rules: readonly (readonly [ProposalOptionIssue, boolean])[] = [
    [proposalOptionIssues.placeholderInLabel, found(label, placeholderPattern)],
    [proposalOptionIssues.instructionInLabel, found(label, internalInstructionPattern)],
    [
      proposalOptionIssues.amountInLabel,
      found(label, amountPattern) || found(label, currencyFirstPattern),
    ],
    [proposalOptionIssues.timeInLabel, found(label, timePattern)],
    [
      proposalOptionIssues.contactOrIdInLabel,
      found(label, emailPattern) || found(label, longNumberPattern) || found(label, idPattern),
    ],
  ];
  return rules.find(([, broken]) => broken)?.[0];
}

/**
 * The options of a proposal. Each option_key appears once: the server stores the options keyed by it
 * (engine.proposal_options, ADR 0017), so a repeated key is a 400 here and not a failed turn later. A
 * label carries nothing the output validator would refuse (labelIssue).
 */
const proposalOptionsSchema = z
  .array(proposalOptionSchema)
  .min(1)
  .max(PROPOSAL_OPTIONS_MAX)
  .superRefine((options, context) => {
    const seen = new Set<string>();
    options.forEach((option, index) => {
      if (seen.has(option.option_key))
        context.addIssue({
          code: 'custom',
          message: proposalOptionIssues.duplicateOptionKey,
          path: [index, 'option_key'],
        });
      seen.add(option.option_key);
      const issue = labelIssue(option.label);
      if (issue !== undefined)
        context.addIssue({ code: 'custom', message: issue, path: [index, 'label'] });
    });
  });

/** register_proposal → proposal_registered (R22). The server stores it as a version (ADR 0017). */
export const registerProposalSchema = z.strictObject({
  kind: z.literal('register_proposal'),
  ...conversationAction,
  /** A profile of the spec; the server checks that it exists (`unknown_profile`). */
  profile_id: profileIdSchema.optional(),
  options: proposalOptionsSchema,
});

/**
 * The values of polizas.estado_confirmado (issuance.carrier_status_field, R22). They are spec data
 * (condition_fields); a test checks that this list and the spec agree.
 */
export const carrierStatusSchema = z.enum(['emitida', 'pendiente', 'rechazada']);
export type CarrierStatus = z.infer<typeof carrierStatusSchema>;

/** register_carrier_status → carrier_status_received (R22). */
export const registerCarrierStatusSchema = z.strictObject({
  kind: z.literal('register_carrier_status'),
  ...conversationAction,
  value: carrierStatusSchema,
});

/** An approved WhatsApp template, for when the 24-hour window is closed (section 3; P-22). */
export const agentTemplateSchema = z.strictObject({
  name: z
    .string()
    .regex(/^[a-z0-9_]+$/)
    .max(TEMPLATE_NAME_MAX),
  /** A language code of the template, such as `es_MX`. */
  language: z.string().regex(/^[a-z]{2,3}(?:_[A-Z]{2})?$/),
  parameters: z.array(z.string().max(TEMPLATE_PARAMETER_MAX)).max(TEMPLATE_PARAMETERS_MAX),
});

/**
 * send_agent_message → agent_message_sent (section 3): exactly one of `text` (inside the window) or
 * `template`. The engine never sees the text; the application layer stores it (ADR 0003).
 */
export const sendAgentMessageSchema = z
  .strictObject({
    kind: z.literal('send_agent_message'),
    ...conversationAction,
    text: z.string().trim().min(1).max(AGENT_TEXT_MAX).optional(),
    template: agentTemplateSchema.optional(),
  })
  .refine((action) => (action.text === undefined) !== (action.template === undefined), {
    message: 'send exactly one of text or template',
    path: ['text'],
  });

/** release_conversation → agent_released. */
export const releaseConversationSchema = z.strictObject({
  kind: z.literal('release_conversation'),
  ...conversationAction,
});

/** pause_assistant → agent_took_over (CH3-45; «Pausar el bot sin escribir»). */
export const pauseAssistantSchema = z.strictObject({
  kind: z.literal('pause_assistant'),
  ...conversationAction,
});

/** One field the profile requires to quote, and of which role (R15). */
export const requiredQuoteFieldSchema = z.strictObject({
  field: fieldNameSchema,
  role: roleSchema.optional(),
});

/**
 * approve_carrier_profile → profiles_changed in the open conversations of the agent. The fields are
 * those of carrier_profile_schema; the spec gives their names, not their types, so the types here are
 * a proposal. `profile_id` says which profile of the spec it configures: the contract did not have it.
 * approved_by and approved_at come from the JWT and the clock. It has no conversation_id.
 */
export const approveCarrierProfileSchema = z.strictObject({
  kind: z.literal('approve_carrier_profile'),
  action_id: uuidSchema,
  profile_id: profileIdSchema,
  carrier_id: shortText,
  product_id: shortText,
  channel: shortText,
  contract_document_version: shortText,
  endorsement_ids: z.array(shortText).max(ENDORSEMENTS_MAX),
  effective_date: calendarDateSchema,
  required_quote_fields_by_role: z.array(requiredQuoteFieldSchema).max(REQUIRED_FIELDS_MAX),
  vehicle_catalog_version: shortText,
  rating_location_type: shortText,
  /** Their structure is not defined yet (carrier_profile_schema): any JSON. [propuesto] */
  coverage_options: z.json(),
  rules: z.json(),
  enabled: z.boolean(),
});

/**
 * capture_field → system_fact with origin `agent`: a new value, or `delete: true` to retract it
 * (section 2.2). `subject_id` says whom the value is about: the `id` of a row of case_subjects of the
 * same conversation (the request, a person or a vehicle), which the server turns into the engine's
 * SubjectRef. Without it, the value is about the request, and the server refuses a field the request
 * does not take (`field_needs_subject`). CRM-01: a correction says which version it corrects, and the
 * turn rejects it with `version_conflict` when the fact moved.
 */
export const captureFieldSchema = z
  .strictObject({
    kind: z.literal('capture_field'),
    ...conversationAction,
    /** A field of «Campos plugin»; the server checks that it exists (`unknown_field`). */
    field: fieldNameSchema,
    /**
     * The subject of the value: subject_id of portal_api.case_subjects (engine.case_subjects.id). The server
     * answers `unknown_subject` when it is not a subject of this conversation, and `incompatible_subject`
     * or `field_needs_subject` when the field does not take that subject, or takes none without one.
     */
    subject_id: uuidSchema.optional(),
    value: z.string().trim().min(1).max(CAPTURED_VALUE_MAX).optional(),
    delete: z.literal(true).optional(),
    /**
     * The `version` of the fact the portal read, of that subject (the request without subject_id):
     * the row with `is_current` of case_file_fact_versions, a retraction included, or 0 when the
     * subject has no such fact yet.
     */
    expected_version: z.int().min(0).max(FACT_VERSION_MAX),
  })
  .refine((action) => (action.value === undefined) !== (action.delete === undefined), {
    message: 'send exactly one of value or delete',
    path: ['value'],
  });

/**
 * set_assistant_enabled → assistant_setting {enabled} in each open conversation of the agent (CH3-46,
 * section 2.4); `assistant_setting_changed` in the TypeScript engine. It has no conversation_id.
 */
export const setAssistantEnabledSchema = z.strictObject({
  kind: z.literal('set_assistant_enabled'),
  action_id: uuidSchema,
  enabled: z.boolean(),
});

/**
 * set_agent_configuration: a new version of the agent's configuration (agent-configuration.ts), the
 * values of its markers and its templates. The server stores it as version max + 1 and the action is
 * `done` at once; it sends no event to the conversations: each turn reads the last version and records
 * it (turns.agent_configuration_version). It has no conversation_id. The whole configuration goes in each version:
 * a marker left out is a marker the agent removes, and `templates` defaults to none.
 */
export const setAgentConfigurationSchema = z.strictObject({
  kind: z.literal('set_agent_configuration'),
  action_id: uuidSchema,
  markers: agentMarkersSchema,
  templates: configuredTemplatesSchema.default({}),
});

// --- The portfolio (POLICY-01, ADR 0019) ------------------------------------------------------------
// The server stores these actions at once (done), as set_agent_configuration: a policy is a record of
// the server, not an event of the engine. register_carrier_status keeps moving R22 in the conversation.

/** Our own cap on a key of the agent or of the issuer at the carrier, and on a policy number (DB-01). */
const POLICY_KEY_MAX = 60;
/** Our own cap on why César marks a version for review. [propuesto] */
const REVIEW_REASON_MAX = 500;

/**
 * The statuses of a policy, as the carrier confirms them. SUPUESTO(SUP-07): the initial set; a
 * cancellation is never inferred, and «vencida» is the end of the term, not a status (P-37).
 */
export const policyStatusSchema = z.enum(['en_tramite', 'emitida', 'rechazada', 'cancelada']);
export type PolicyStatus = z.infer<typeof policyStatusSchema>;

/** An amount of the premium in cents of MXN. */
const premiumPartCents = z.int().min(0).max(Number.MAX_SAFE_INTEGER);

/**
 * The premium as the carrier breaks it down (F23). A part that does not add up is stored as it came,
 * and the server marks the version for review: it never adjusts an amount.
 */
export const policyPremiumSchema = z.strictObject({
  net_cents: premiumPartCents.optional(),
  fees_cents: premiumPartCents.optional(),
  surcharge_cents: premiumPartCents.optional(),
  tax_cents: premiumPartCents.optional(),
  total_cents: premiumPartCents.min(1).optional(),
  currency: z.literal('MXN'),
});

/**
 * The roles a person holds in a policy (POLICY-01, PR 4): the ones of subjects.roles of the spec that a
 * policy names. «asegurado» waits for César (P-54); adding a role later is an additive migration.
 */
export const policyPartyRoleSchema = z.enum(['contratante', 'pagador', 'beneficiario_preferente']);
export type PolicyPartyRole = z.infer<typeof policyPartyRoleSchema>;

/**
 * A person of the policy: a subject of the policy's conversation (portal_api.case_subjects), never a
 * copy of a name (ADR 0019). César picks a subject that exists; he does not create persons (CH3-60).
 */
export const policyPartySchema = z.strictObject({
  role: policyPartyRoleSchema,
  subject_id: uuidSchema,
});

/**
 * A vehicle of the policy: a vehicle subject of its conversation, with what the carrier confirmed for it
 * as text kept in the version (F10). A later correction of the conversation's fact does not change the
 * issued policy. Each one may come later with correct_policy (P-56).
 */
export const policyVehicleSchema = z.strictObject({
  subject_id: uuidSchema,
  vin: z.string().trim().min(1).max(POLICY_KEY_MAX).optional(),
  plates: z.string().trim().min(1).max(POLICY_KEY_MAX).optional(),
  engine_number: z.string().trim().min(1).max(POLICY_KEY_MAX).optional(),
});

/** A role once per person, and a vehicle once: the same pair twice is a mistake of the portal. */
const uniqueBy = <T>(items: readonly T[], key: (item: T) => string): boolean =>
  new Set(items.map(key)).size === items.length;

/**
 * What the carrier confirmed about a policy: one whole version (engine.policy_versions). The issued term
 * comes only from the carrier, never from the start the customer wished nor the one offered.
 * SUPUESTO(SUP-08): calendar days, both ends of the term included, without the hour (P-36). An end
 * before the start is stored and marked for review by the server, never refused.
 */
export const policyTermsSchema = z.strictObject({
  status: policyStatusSchema,
  /**
   * Text, never a number (F06). Part of the version: a policy registered in progress gets it later,
   * and a wrong one is corrected with history. Not unique until César answers P-37.
   */
  policy_number: z.string().trim().min(1).max(POLICY_KEY_MAX).optional(),
  issued_on: calendarDateSchema.optional(),
  coverage_start_on: calendarDateSchema.optional(),
  coverage_end_on: calendarDateSchema.optional(),
  /** The product and the package contracted, not the customer's preference (Q18). */
  product: shortText.optional(),
  package: shortText.optional(),
  /** The frequency contracted, not the one the customer preferred (Q21). */
  payment_frequency: paymentFrequencySchema.optional(),
  premium: policyPremiumSchema.optional(),
  /** Opaque, as the document of a proposal option. */
  document_id: uuidSchema.optional(),
  agent_key: z.string().trim().min(1).max(POLICY_KEY_MAX).optional(),
  issuer_key: z.string().trim().min(1).max(POLICY_KEY_MAX).optional(),
  /** César marks the version for review and says why. */
  review_reason: z.string().trim().min(1).max(REVIEW_REASON_MAX).optional(),
  /**
   * The persons of this version (PR 4). Whole, like the rest of the version: a correction that leaves
   * them out leaves the new version without them. Only for a policy with a conversation.
   */
  parties: z
    .array(policyPartySchema)
    .max(20)
    .refine((parties) => uniqueBy(parties, (party) => `${party.role}:${party.subject_id}`), {
      message: 'a role is given once per person',
    })
    .optional(),
  /** The vehicles of this version (PR 4), whole. How many a policy covers waits for César (P-55). */
  vehicles: z
    .array(policyVehicleSchema)
    .max(20)
    .refine((vehicles) => uniqueBy(vehicles, (vehicle) => vehicle.subject_id), {
      message: 'a vehicle is given once',
    })
    .optional(),
});
export type PolicyTerms = z.infer<typeof policyTermsSchema>;

/**
 * Where a policy comes from. Its customer is the customer of that conversation (SUPUESTO(SUP-09): the
 * identity of the channel until ID-02). A proposal names the option César registered (OFFER-01).
 */
export const policySourceSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('proposal'),
    conversation_id: uuidSchema,
    proposal_version: z.int().min(1).max(2_147_483_647),
    option_key: z
      .string()
      .regex(/^[a-z0-9_-]+$/)
      .max(OPTION_KEY_MAX),
  }),
  z.strictObject({ kind: z.literal('agent'), conversation_id: uuidSchema }),
]);

/**
 * register_policy: a new policy with its first version. Of the agent: it has no conversation_id of its
 * own, because a policy may come without one (an import, later); the conversation goes in `source`.
 * The policy's id is the action_id, unique per tenant as the action.
 */
export const registerPolicySchema = z.strictObject({
  kind: z.literal('register_policy'),
  action_id: uuidSchema,
  source: policySourceSchema,
  /** As the carrier names itself; there is no catalog of carriers yet. */
  carrier: shortText,
  terms: policyTermsSchema,
});

/**
 * correct_policy: a new whole version of a policy, on the version the portal read. If the policy moved
 * meanwhile, the server answers 409 version_conflict and stores nothing.
 */
export const correctPolicySchema = z.strictObject({
  kind: z.literal('correct_policy'),
  action_id: uuidSchema,
  policy_id: uuidSchema,
  expected_version: z.int().min(1).max(2_147_483_647),
  terms: policyTermsSchema,
});

/**
 * link_renewal: César confirms that `policy_id` renews `renews_policy_id`. Never from Q02 «renovar» nor
 * from oportunidades.vencimiento_actual (F05).
 */
export const linkRenewalSchema = z
  .strictObject({
    kind: z.literal('link_renewal'),
    action_id: uuidSchema,
    policy_id: uuidSchema,
    renews_policy_id: uuidSchema,
  })
  .refine((action) => action.policy_id !== action.renews_policy_id, {
    message: 'a policy does not renew itself',
    path: ['renews_policy_id'],
  });

// --- Receipts and payments (PAY-01, ADR 0020) --------------------------------------------------------
// Stored at once (done), as the portfolio: no component of the system pays nor confirms a payment by
// itself (R22), and nothing divides the premium into receipts.

/** Our own cap on the receipts one action registers: a monthly policy has twelve. [propuesto] */
const RECEIPTS_PER_ACTION_MAX = 24;
/** Our own cap on how a payment was made, as the source says it. Never card data (R21). [propuesto] */
const PAYMENT_METHOD_MAX = 60;

/** An amount in cents of MXN, SUPUESTO(SUP-13). */
const amountCents = z.int().min(1).max(Number.MAX_SAFE_INTEGER);

/**
 * What a receipt says, as the carrier writes it: one whole version (engine.receipt_versions).
 * SUPUESTO(SUP-10): a document of the carrier. Overdue and paid are not here: the views compute them.
 */
export const receiptTermsSchema = z
  .strictObject({
    /**
     * The carrier's text, never a number, and «n de m» as it writes it, when it does. Part of the
     * version: a receipt registered without them gets them later, with history.
     */
    receipt_number: z.string().trim().min(1).max(POLICY_KEY_MAX).optional(),
    sequence: z.int().min(1).max(2_147_483_647).optional(),
    sequence_total: z.int().min(1).max(2_147_483_647).optional(),
    amount_cents: amountCents,
    currency: z.literal('MXN'),
    /** SUPUESTO(SUP-08): calendar days, without the hour. Whether it is the last day to pay is P-50. */
    due_on: calendarDateSchema.optional(),
    period_start_on: calendarDateSchema.optional(),
    period_end_on: calendarDateSchema.optional(),
    status: z.enum(['vigente', 'cancelado']),
    /** Opaque, as the document of a policy version. */
    document_id: uuidSchema.optional(),
    review_reason: z.string().trim().min(1).max(REVIEW_REASON_MAX).optional(),
  })
  .refine(
    (terms) =>
      terms.sequence === undefined ||
      terms.sequence_total === undefined ||
      terms.sequence <= terms.sequence_total,
    { message: 'sequence_after_total', path: ['sequence'] },
  );
export type ReceiptTerms = z.infer<typeof receiptTermsSchema>;

/** One receipt of register_receipts. Its id is the portal's, as an action_id. */
export const newReceiptSchema = z.strictObject({
  receipt_id: uuidSchema,
  terms: receiptTermsSchema,
});

/**
 * register_receipts: one or several receipts of a policy, as the carrier issued them. Never a calendar
 * made by dividing the premium (F24).
 */
export const registerReceiptsSchema = z.strictObject({
  kind: z.literal('register_receipts'),
  action_id: uuidSchema,
  policy_id: uuidSchema,
  receipts: z
    .array(newReceiptSchema)
    .min(1)
    .max(RECEIPTS_PER_ACTION_MAX)
    .superRefine((receipts, context) => {
      const seen = new Set<string>();
      receipts.forEach((receipt, index) => {
        if (seen.has(receipt.receipt_id))
          context.addIssue({
            code: 'custom',
            message: 'duplicate_receipt_id',
            path: [index, 'receipt_id'],
          });
        seen.add(receipt.receipt_id);
      });
    }),
});

/** correct_receipt: a new whole version of a receipt, on the version the portal read. */
export const correctReceiptSchema = z.strictObject({
  kind: z.literal('correct_receipt'),
  action_id: uuidSchema,
  receipt_id: uuidSchema,
  expected_version: z.int().min(1).max(2_147_483_647),
  terms: receiptTermsSchema,
});

/**
 * register_payment: a payment against a receipt; its id is the action_id. SUPUESTO(SUP-11): what the
 * customer says is reportado, and only César or the carrier confirm it. A partial payment is one
 * smaller than the receipt.
 */
export const registerPaymentSchema = z
  .strictObject({
    kind: z.literal('register_payment'),
    action_id: uuidSchema,
    receipt_id: uuidSchema,
    amount_cents: amountCents,
    currency: z.literal('MXN'),
    paid_on: calendarDateSchema.optional(),
    /** As the source says it («referencia», «domiciliación»). Never card data (R21). */
    method: z.string().trim().min(1).max(PAYMENT_METHOD_MAX).optional(),
    state: z.enum(['reportado', 'confirmado']),
    /** Who says the payment happened. */
    reported_by: z.enum(['customer', 'agent', 'carrier']),
    document_id: uuidSchema.optional(),
    review_reason: z.string().trim().min(1).max(REVIEW_REASON_MAX).optional(),
  })
  .refine((action) => action.state === 'reportado' || action.reported_by !== 'customer', {
    message: 'a payment the customer reports stays reportado until César or the carrier confirm it',
    path: ['state'],
  });

/** review_payment: César confirms or rejects a payment, on the version the portal read. */
export const reviewPaymentSchema = z.strictObject({
  kind: z.literal('review_payment'),
  action_id: uuidSchema,
  payment_id: uuidSchema,
  expected_version: z.int().min(1).max(2_147_483_647),
  state: z.enum(['confirmado', 'rechazado']),
  /** Who confirms or rejects it: César, or the carrier through César. */
  reviewed_by: z.enum(['agent', 'carrier']),
  review_reason: z.string().trim().min(1).max(REVIEW_REASON_MAX).optional(),
});

/**
 * What a commission says, as the source gives it (PAY-01, PR 4). SUPUESTO(SUP-12): never computed; the
 * rate is the source's text, never applied to the base.
 */
export const commissionTermsSchema = z
  .strictObject({
    amount_cents: amountCents,
    currency: z.literal('MXN'),
    basis_cents: amountCents.optional(),
    rate_text: z.string().trim().min(1).max(POLICY_KEY_MAX).optional(),
    settlement_status: z.enum(['pendiente', 'liquidada']),
    settled_on: calendarDateSchema.optional(),
    document_id: uuidSchema.optional(),
    review_reason: z.string().trim().min(1).max(REVIEW_REASON_MAX).optional(),
  })
  .refine((terms) => terms.settled_on === undefined || terms.settlement_status === 'liquidada', {
    message: 'only a settled commission has a settlement date',
    path: ['settled_on'],
  });
export type CommissionTerms = z.infer<typeof commissionTermsSchema>;

/** register_commission: a commission of a policy, and of one of its receipts if the source says so. */
export const registerCommissionSchema = z.strictObject({
  kind: z.literal('register_commission'),
  action_id: uuidSchema,
  policy_id: uuidSchema,
  receipt_id: uuidSchema.optional(),
  beneficiary: z.enum(['agente', 'promotor']),
  terms: commissionTermsSchema,
});

/** correct_commission: a new whole version of a commission, on the version the portal read. */
export const correctCommissionSchema = z.strictObject({
  kind: z.literal('correct_commission'),
  action_id: uuidSchema,
  commission_id: uuidSchema,
  expected_version: z.int().min(1).max(2_147_483_647),
  terms: commissionTermsSchema,
});

/** B4: an explicit association only. It neither imports values nor merges customer identities. */
export const linkLegacyContactSchema = z.strictObject({
  kind: z.literal('link_legacy_contact'),
  ...conversationAction,
  legacy_contact_id: uuidSchema,
});

/** The body of POST /portal/v1/actions: one action, discriminated by `kind` (section 5). */
export const portalActionSchema = z.discriminatedUnion('kind', [
  registerProposalSchema,
  registerCarrierStatusSchema,
  sendAgentMessageSchema,
  releaseConversationSchema,
  pauseAssistantSchema,
  approveCarrierProfileSchema,
  captureFieldSchema,
  setAssistantEnabledSchema,
  setAgentConfigurationSchema,
  registerPolicySchema,
  correctPolicySchema,
  linkRenewalSchema,
  registerReceiptsSchema,
  correctReceiptSchema,
  registerPaymentSchema,
  reviewPaymentSchema,
  registerCommissionSchema,
  correctCommissionSchema,
  linkLegacyContactSchema,
]);
/** An action as the server has it after parsing (branded ids). */
export type PortalAction = z.output<typeof portalActionSchema>;
/** An action as the portal writes it, before parsing. */
export type PortalActionInput = z.input<typeof portalActionSchema>;

/** The kinds of action, in the order of section 2.2. */
export const portalActionKindSchema = z.enum([
  'register_proposal',
  'register_carrier_status',
  'send_agent_message',
  'release_conversation',
  'pause_assistant',
  'approve_carrier_profile',
  'capture_field',
  'set_assistant_enabled',
  'set_agent_configuration',
  'register_policy',
  'correct_policy',
  'link_renewal',
  'register_receipts',
  'correct_receipt',
  'register_payment',
  'review_payment',
  'register_commission',
  'correct_commission',
  'link_legacy_contact',
]);
export type PortalActionKind = z.infer<typeof portalActionKindSchema>;

/**
 * Who may send each action («Quién puede», section 2.2; roles of section 4). César (`agent_owner`) sends
 * all of them; the inbox users send what the column gives to «César y la bandeja».
 */
export const actionRoles = {
  register_proposal: ['agent_owner'],
  register_carrier_status: ['agent_owner'],
  send_agent_message: ['agent_owner', 'inbox_operator'],
  release_conversation: ['agent_owner', 'inbox_operator'],
  pause_assistant: ['agent_owner', 'inbox_operator'],
  approve_carrier_profile: ['agent_owner'],
  capture_field: ['agent_owner', 'inbox_operator'],
  set_assistant_enabled: ['agent_owner'],
  set_agent_configuration: ['agent_owner'],
  register_policy: ['agent_owner'],
  correct_policy: ['agent_owner'],
  link_renewal: ['agent_owner'],
  register_receipts: ['agent_owner'],
  correct_receipt: ['agent_owner'],
  register_payment: ['agent_owner'],
  review_payment: ['agent_owner'],
  register_commission: ['agent_owner'],
  correct_commission: ['agent_owner'],
  link_legacy_contact: ['agent_owner'],
} as const satisfies Record<PortalActionKind, readonly AppRole[]>;

/** Whether a role may send a kind of action; the server answers `forbidden_role` otherwise. */
export function mayRoleSend(role: AppRole, kind: PortalActionKind): boolean {
  const allowed: readonly AppRole[] = actionRoles[kind];
  return allowed.includes(role);
}

/** The state of an action in portal_actions (section 1.2). */
export const actionStatusSchema = z.enum(['pending', 'done', 'rejected']);
export type ActionStatus = z.infer<typeof actionStatusSchema>;

/**
 * Why an action ended `rejected` after it was accepted: it did not fit the situation of the
 * conversation (`event_not_allowed`), the subject of a capture_field did not fit its field in the
 * engine's state (`unknown_subject`, `incompatible_subject`, `field_needs_subject`: the errors of step,
 * StepError), or the 24-hour window closed before the text went out (`service_window_closed`), or a
 * capture_field corrected a version that is no longer the current one (`version_conflict`, CRM-01):
 * the portal reads the fact again and shows it. What the
 * server can tell before accepting is answered at once as a problem (problem.ts).
 */
export const actionRejectionReasonSchema = z.enum([
  'event_not_allowed',
  'unknown_subject',
  'incompatible_subject',
  'field_needs_subject',
  'service_window_closed',
  'processing_failed',
  'version_conflict',
]);
export type ActionRejectionReason = z.infer<typeof actionRejectionReasonSchema>;

/**
 * The 202 of POST /portal/v1/actions. A new action is `pending`. A retry with the same action_id and
 * the same body is answered with the state it has in portal_actions, with its reason if rejected.
 * [propuesto: the contract only described the first case]
 */
export const actionAcceptedSchema = z.discriminatedUnion('status', [
  z.strictObject({ action_id: uuidSchema, status: z.literal('pending') }),
  z.strictObject({ action_id: uuidSchema, status: z.literal('done') }),
  z.strictObject({
    action_id: uuidSchema,
    status: z.literal('rejected'),
    reason: actionRejectionReasonSchema,
  }),
]);
export type ActionAccepted = z.infer<typeof actionAcceptedSchema>;
