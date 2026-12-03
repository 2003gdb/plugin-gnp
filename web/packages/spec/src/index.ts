// The spec as typed data (ADR 0002): the Zod schema of the export and the types that come out of it with
// z.infer. The engine imports the types with `import type`. The loader of the spec comes in the second
// PR of task 1.A.

/** Name of this package. */
export const packageName = '@insurance-agent-platform/spec';

export { autoIntakeSchema } from './schema/auto-intake.ts';
export type { AutoIntake } from './schema/auto-intake.ts';

export {
  fieldCaptureSchema,
  fieldCaptureFieldSchema,
  fieldCaptureTypeSchema,
  fieldCaptureQuestionSchema,
  fieldCaptureSignalSchema,
  signalExcludesFields,
  staticExcludedFields,
  fieldCaptureObservedValueSchema,
  fieldCaptureObservationValueSchema,
  observationScopeAllowed,
} from './schema/field-capture.ts';
export type {
  FieldCapture,
  FieldCaptureField,
  FieldCaptureType,
  FieldCaptureListScope,
  FieldCaptureQuestion,
  FieldCaptureSignal,
  FieldCaptureObservedValue,
  FieldCaptureSnapshot,
  NormalizedFieldValue,
  PostalCodeAbsence,
} from './schema/field-capture.ts';

export { specModelSchema } from './schema/spec-model.ts';
export type { ReferenceProblem } from './schema/references.ts';
export { findReferenceProblems } from './schema/references.ts';

export type {
  AnswerClass,
  BotMessage,
  Handler,
  PluginField,
  Profile,
  Question,
  Rule,
  Scenario,
  SpecModel,
} from './schema/model.ts';
export {
  answerClassSchema,
  botMessageSchema,
  handlerSchema,
  pluginFieldSchema,
  profileSchema,
  questionSchema,
  ruleSchema,
  scenarioSchema,
  specShapeSchema,
} from './schema/model.ts';

export type { SpecParameters } from './schema/parameters.ts';
export {
  OPTION_MARKERS,
  possessiveDeterminersSchema,
  specParametersSchema,
  textWithMarkers,
  VERSION_MARKERS,
  VEHICLE_REFERENCE_MARKERS,
} from './schema/parameters.ts';

export type { Condition, EqualsSubject } from './schema/condition.ts';
export { conditionSchema, equalsSubjectSchema } from './schema/condition.ts';

export type {
  BotMessageId,
  ClassCode,
  ClassId,
  FieldName,
  HandlerId,
  ProfileId,
  QuestionId,
  PolicyRuleId,
  RuleId,
  ScenarioId,
  SectionName,
  SpecHash,
} from './schema/ids.ts';
export {
  botMessageIdSchema,
  classCodeSchema,
  classIdSchema,
  fieldNameSchema,
  handlerIdSchema,
  profileIdSchema,
  questionIdSchema,
  policyRuleIdSchema,
  ruleIdSchema,
  scenarioIdSchema,
  sectionNameSchema,
  specHashSchema,
} from './schema/ids.ts';

export type {
  FieldContext,
  FieldStatus,
  HandlerScope,
  HandlerStatus,
  NextState,
  NoticeKind,
  QuestionContext,
  QuestionType,
  ReadinessState,
  ReviewTrigger,
  Role,
  Stage,
  Status,
} from './schema/vocabulary.ts';
export {
  fieldContextSchema,
  fieldStatusSchema,
  handlerScopeSchema,
  handlerStatusSchema,
  nextStateSchema,
  noticeKindSchema,
  questionContextSchema,
  questionTypeSchema,
  readinessStateSchema,
  reviewTriggerSchema,
  roleSchema,
  stageSchema,
  statusSchema,
} from './schema/vocabulary.ts';
