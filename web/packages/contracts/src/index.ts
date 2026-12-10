// The contract between the portal and the server, as Zod schemas and the types z.infer gives
// (docs/01-architecture/portal-integration/README.md, section 5; coding standards, section 3.1). The
// portal (apps/web) and the server (apps/server) import it from the workspace. It depends on zod and on
// the main entry of packages/spec, never on its loader, on the engine, on an HTTP framework or on a
// database library (README.md of this package).

/** Name of this package. */
export const packageName = '@insurance-agent-platform/contracts';

export { captureFieldsSchema, fieldCaptureFieldSchema } from './capture-fields.ts';
export type { CaptureFields, FieldCaptureField } from './capture-fields.ts';
export {
  autoCommonCaptureFieldsSchema,
  captureCatalogFieldSchema,
  captureCatalogSchema,
} from './capture-catalog.ts';
export type { CaptureCatalog, CaptureCatalogField } from './capture-catalog.ts';
export { autoIntakeAssessmentSchema } from './auto-intake.ts';
export type { AutoIntakeAssessment } from './auto-intake.ts';
export { confirmedPolicyTermSchema } from './confirmed-policy-term.ts';
export type { ConfirmedPolicyTerm } from './confirmed-policy-term.ts';

export {
  AGENT_TEXT_MAX,
  actionAcceptedSchema,
  actionRejectionReasonSchema,
  actionRoles,
  actionStatusSchema,
  agentTemplateSchema,
  appRoleSchema,
  approveCarrierProfileSchema,
  captureFieldSchema,
  carrierStatusSchema,
  commissionTermsSchema,
  correctCommissionSchema,
  correctPolicySchema,
  registerCommissionSchema,
  correctReceiptSchema,
  newReceiptSchema,
  receiptTermsSchema,
  registerPaymentSchema,
  registerReceiptsSchema,
  reviewPaymentSchema,
  linkRenewalSchema,
  linkLegacyContactSchema,
  policyPartyRoleSchema,
  policyPartySchema,
  policyPremiumSchema,
  policySourceSchema,
  policyStatusSchema,
  policyTermsSchema,
  policyVehicleSchema,
  registerPolicySchema,
  mayRoleSend,
  pauseAssistantSchema,
  paymentFrequencySchema,
  portalActionKindSchema,
  portalActionSchema,
  proposalOptionIssues,
  proposalOptionLimits,
  proposalOptionSchema,
  registerCarrierStatusSchema,
  registerProposalSchema,
  releaseConversationSchema,
  requiredQuoteFieldSchema,
  sendAgentMessageSchema,
  setAgentConfigurationSchema,
  setAssistantEnabledSchema,
} from './actions.ts';
export type {
  ActionAccepted,
  ActionRejectionReason,
  ActionStatus,
  AppRole,
  CarrierStatus,
  PolicyStatus,
  PolicyPartyRole,
  CommissionTerms,
  PolicyTerms,
  ReceiptTerms,
  PaymentFrequency,
  PortalAction,
  PortalActionInput,
  PortalActionKind,
} from './actions.ts';

export {
  PROBLEM_MEDIA_TYPE,
  problemFieldErrorSchema,
  problemReasonSchema,
  problemSchema,
  problemStatuses,
  problemType,
  specErrorSchema,
} from './problem.ts';
export type { Problem, ProblemReason, SpecError } from './problem.ts';

export {
  agentConfigurationRowSchema,
  agentNoticeRowSchema,
  agentSettingsRowSchema,
  caseFileFactRowSchema,
  caseFileFactVersionRowSchema,
  confirmationSchema,
  conversationMessageRowSchema,
  conversationQuestionRowSchema,
  conversationStatusRowSchema,
  crmStageSchema,
  deliveryStatusSchema,
  endReasonSchema,
  factSourceKindSchema,
  factSourceOriginSchema,
  factSourceReasonSchema,
  factStatusSchema,
  handoffFactRefSchema,
  handoffReasonSchema,
  handoffRowSchema,
  messageAuthorSchema,
  messageDirectionSchema,
  portalActionRowSchema,
  portalViewRowSchemas,
  legacyContactCaseRowSchema,
  questionStateSchema,
  readinessByCarrierRowSchema,
  conversationPendingRowSchema,
  caseSubjectRowSchema,
  pendingFieldSchema,
  redactionSchema,
  situationSchema,
  subjectKindSchema,
  withAgentReasonSchema,
  conversationProposalRowSchema,
  customerPolicyRowSchema,
  policyCommissionRowSchema,
  policyConsistencyRowSchema,
  policyPartyRowSchema,
  policyVehicleRowSchema,
  policyReceiptRowSchema,
  receiptConsistencyRowSchema,
  receiptPaymentRowSchema,
  policyVersionRowSchema,
  proposalOptionRowSchema,
} from './views.ts';
export type {
  LegacyContactCaseRow,
  AgentConfigurationRow,
  AgentNoticeRow,
  AgentSettingsRow,
  CaseFileFactRow,
  CaseFileFactVersionRow,
  ConversationMessageRow,
  ConversationProposalRow,
  CustomerPolicyRow,
  PolicyCommissionRow,
  PolicyConsistencyRow,
  PolicyPartyRow,
  PolicyVehicleRow,
  PolicyReceiptRow,
  ReceiptConsistencyRow,
  ReceiptPaymentRow,
  PolicyVersionRow,
  ConversationQuestionRow,
  ConversationStatusRow,
  CrmStage,
  DeliveryStatus,
  HandoffFactRef,
  HandoffRow,
  PortalActionRow,
  PortalViewName,
  PortalViewRow,
  ProposalOptionRow,
  ReadinessByCarrierRow,
  ConversationPendingRow,
  CaseSubjectRow,
  PendingField,
  Redaction,
  SituationKind,
} from './views.ts';

export {
  BROADCAST_EVENT,
  actionBroadcastSchema,
  assistantSettingBroadcastSchema,
  broadcastPayloadSchema,
  conversationBroadcastSchema,
  inboxTopic,
  messageBroadcastSchema,
  noticeBroadcastSchema,
  viewsToReload,
} from './realtime.ts';
export type { BroadcastKind, BroadcastPayload } from './realtime.ts';

export {
  agentMarkerSchema,
  agentMarkersSchema,
  configuredTemplateSchema,
  configuredTemplatesSchema,
} from './agent-configuration.ts';
export type {
  AgentMarker,
  AgentMarkers,
  ConfiguredTemplate,
  ConfiguredTemplates,
} from './agent-configuration.ts';

export { calendarDateSchema, countSchema, instantSchema, uuidSchema } from './shared.ts';
export {
  amountPattern,
  emailPattern,
  foldText,
  holdsForbiddenPromise,
  idPattern,
  internalInstructionPattern,
  longNumberPattern,
  placeholderPattern,
  timePattern,
} from './reply-text.ts';
