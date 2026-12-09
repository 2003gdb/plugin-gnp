// The errors of the portal's HTTP routes as application/problem+json (RFC 9457; coding standards,
// section 6; portal contract, section 2.1). They are answered at once, before the action is accepted;
// what happens after acceptance goes to portal_actions (actions.ts). No problem carries a value the user
// sent, a trace or personal data (principle 6).
import { z } from 'zod';

/** The media type of a problem (RFC 9457, section 3). */
export const PROBLEM_MEDIA_TYPE = 'application/problem+json';

/** The kinds of problem: the `reason` member of each problem. */
export const problemReasonSchema = z.enum([
  'validation_failed',
  'unauthenticated',
  'mfa_required',
  'forbidden_role',
  'conversation_not_found',
  'action_id_reused',
  'service_window_closed',
  'payload_too_large',
  'unsupported_media_type',
  'spec_validation_failed',
  'internal_error',
  'policy_not_found',
  'confirmed_policy_term_not_found',
  'proposal_option_not_found',
  'version_conflict',
  'policy_already_renews',
  'renewal_already_issued',
  'renewal_cycle',
  'receipt_not_found',
  'payment_not_found',
  'receipt_already_exists',
  'commission_not_found',
  'receipt_of_another_policy',
  'unknown_subject',
  'incompatible_subject',
  'legacy_contact_not_found',
  'legacy_contact_conflict',
  'legacy_contact_link_unavailable',
]);
export type ProblemReason = z.infer<typeof problemReasonSchema>;

/**
 * Each problem: its HTTP status and what it means. [propuesto, except service_window_closed, which the
 * contract already had in section 3]
 */
export const problemStatuses = {
  /** The body is not JSON or does not match the schema of its action; `errors` says where. */
  validation_failed: 400,
  /** No JWT, or one that does not verify. */
  unauthenticated: 401,
  /** The session is not `aal2` (MFA, section 4; ADR 0007). */
  mfa_required: 403,
  /** The `app_role` of the JWT may not send this kind of action (actionRoles). */
  forbidden_role: 403,
  /** The conversation does not exist for the tenant of the JWT. */
  conversation_not_found: 404,
  /** The action_id was already used with a different body. */
  action_id_reused: 409,
  /** `text` with the 24-hour window closed: only a template can go out (section 3). */
  service_window_closed: 409,
  /** The body is larger than the server accepts. */
  payload_too_large: 413,
  /** The body is not application/json. */
  unsupported_media_type: 415,
  /** The body matches its schema but not the spec: `spec_error` says which check failed. */
  spec_validation_failed: 422,
  /** Anything else; the details stay in the server log, without personal data. */
  internal_error: 500,
  /** A policy of the action does not exist for the tenant of the JWT (POLICY-01). */
  policy_not_found: 404,
  /** The selected conversation and policy have no visible, confirmed term. */
  confirmed_policy_term_not_found: 404,
  /** register_policy names an option César did not register in that conversation. */
  proposal_option_not_found: 404,
  /** correct_policy on a version that is no longer the current one: read the policy again. */
  version_conflict: 409,
  /** link_renewal on a policy that already renews another one. */
  policy_already_renews: 409,
  /** The earlier policy would have two issued renewals. */
  renewal_already_issued: 409,
  /** The link would close a loop of renewals. */
  renewal_cycle: 422,
  /** A receipt of the action does not exist for the tenant of the JWT (PAY-01). */
  receipt_not_found: 404,
  /** The payment of review_payment does not exist for the tenant of the JWT. */
  payment_not_found: 404,
  /** A receipt_id of register_receipts is already a receipt. */
  receipt_already_exists: 409,
  /** The commission of correct_commission does not exist for the tenant of the JWT. */
  commission_not_found: 404,
  /** register_commission names a receipt of another policy. */
  receipt_of_another_policy: 422,
  /**
   * A person or vehicle of a policy (POLICY-01, PR 4) that is not a subject of the policy's
   * conversation, or a policy without a conversation (an import) that names one.
   */
  unknown_subject: 422,
  /** A person given as a vehicle of a policy, or a vehicle given as one of its persons. */
  incompatible_subject: 422,
  /** No contact of this tenant has the chosen id; foreign and absent contacts are indistinguishable. */
  legacy_contact_not_found: 404,
  /** This conversation is already associated with another contact. No implicit reassignment. */
  legacy_contact_conflict: 409,
  /** The privileged local bridge is not installed or its required legacy schema is unavailable. */
  legacy_contact_link_unavailable: 503,
} as const satisfies Record<ProblemReason, number>;

/**
 * What the spec refuses in an action that matches its schema: a field, a profile or a carrier status
 * the spec does not have, as validateEvent of the engine says it (EventError); or, in
 * set_agent_configuration, a template for a part that cannot go out with the window closed
 * (window.template_parts) or a variable that is not a marker of that part's text, which the server
 * checks itself; or, in register_proposal, an option label the output validator would refuse for what
 * only the server can see: a phrase of output.forbidden_promises or sensitive data (ADR 0017); or, in
 * capture_field, a field César never captures (`field_not_capturable`, CH3-65: the system's, the
 * channel's and the integration's, agent_capture.uncapturable_fields), a subject_id that is not a
 * subject of the conversation (`unknown_subject`), a subject the field does not take
 * (`incompatible_subject`), or no subject for a field that does not take the request
 * (`field_needs_subject`) (CRM-01), or card data in its value (`sensitive_data`, R21); or, in an action
 * the server only stores, card data in any of its texts (`sensitive_data`, R21).
 */
export const specErrorSchema = z.enum([
  'unknown_field',
  'unknown_profile',
  'unknown_carrier_status',
  'unknown_template_part',
  'unknown_template_variable',
  'unsendable_label',
  'field_not_capturable',
  'unknown_subject',
  'incompatible_subject',
  'field_needs_subject',
  'sensitive_data',
]);
export type SpecError = z.infer<typeof specErrorSchema>;

/** Where a body failed its schema: the path and Zod's message, never the value (principle 6). */
export const problemFieldErrorSchema = z.strictObject({
  path: z.string(),
  message: z.string(),
});

/** The URI of each kind of problem (RFC 9457, `type`): a URN, because there is no public domain yet. */
export function problemType(reason: ProblemReason): string {
  return `urn:insurance-agent-platform:problem:${reason}`;
}

/** A problem as the server answers it and the portal reads it. `reason` is the extension member. */
export const problemSchema = z.object({
  type: z.string(),
  title: z.string(),
  status: z.int().min(400).max(599),
  detail: z.string().optional(),
  instance: z.string().optional(),
  reason: problemReasonSchema,
  /** With validation_failed. */
  errors: z.array(problemFieldErrorSchema).optional(),
  /** With spec_validation_failed: what failed and where, as validateEvent says it. */
  spec_error: z.strictObject({ kind: specErrorSchema, path: z.string() }).optional(),
});
export type Problem = z.infer<typeof problemSchema>;
