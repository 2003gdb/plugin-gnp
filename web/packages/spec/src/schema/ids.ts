// Branded ids of the spec (coding standards, section 4.2, rule 5). The ids are data keys and are used as
// they come (section 5, rule 7). Build one with its schema, e.g. questionIdSchema.parse('Q01'): no type
// assertions.
import { z } from 'zod';

/** A question of spec/questions/: Qnn, and Enn for issuance. */
export const questionIdSchema = z
  .string()
  .regex(/^[QE]\d{2}$/)
  .brand<'QuestionId'>();
export type QuestionId = z.infer<typeof questionIdSchema>;

/** An answer class: the question id and its number, Q01-01. */
export const classIdSchema = z
  .string()
  .regex(/^[QE]\d{2}-\d{2}$/)
  .brand<'ClassId'>();
export type ClassId = z.infer<typeof classIdSchema>;

/** «Código normalizado» of a class. Unique within its question, repeated across questions. */
export const classCodeSchema = z
  .string()
  .regex(/^[a-z0-9_]+$/)
  .brand<'ClassCode'>();
export type ClassCode = z.infer<typeof classCodeSchema>;

/** A handler of spec/exceptions.md: Xnn. */
export const handlerIdSchema = z
  .string()
  .regex(/^X\d{2}$/)
  .brand<'HandlerId'>();
export type HandlerId = z.infer<typeof handlerIdSchema>;

/** A rule of the assistant: Rnn. */
export const ruleIdSchema = z
  .string()
  .regex(/^R\d{2}$/)
  .brand<'RuleId'>();
export type RuleId = z.infer<typeof ruleIdSchema>;

/** A policy rule of spec/policy-rules.md: RPnn. */
export const policyRuleIdSchema = z
  .string()
  .regex(/^RP\d{2}$/)
  .brand<'PolicyRuleId'>();
export type PolicyRuleId = z.infer<typeof policyRuleIdSchema>;

/** A message of spec/bot-messages.md that is neither a question nor a handler's text: B01, B02. */
export const botMessageIdSchema = z
  .string()
  .regex(/^B\d{2}$/)
  .brand<'BotMessageId'>();
export type BotMessageId = z.infer<typeof botMessageIdSchema>;

/** A scenario of the spec: Snn. */
export const scenarioIdSchema = z
  .string()
  .regex(/^S\d{2}$/)
  .brand<'ScenarioId'>();
export type ScenarioId = z.infer<typeof scenarioIdSchema>;

/** A carrier profile: P-GNP-I, P-QUA. */
export const profileIdSchema = z
  .string()
  .regex(/^P-[A-Z]+(?:-[A-Z]+)*$/)
  .brand<'ProfileId'>();
export type ProfileId = z.infer<typeof profileIdSchema>;

/** A field of spec/plugin-fields.md («Campo técnico»): vehiculos.tipo_vehiculo. */
export const fieldNameSchema = z
  .string()
  .regex(/^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)+$/)
  .brand<'FieldName'>();
export type FieldName = z.infer<typeof fieldNameSchema>;

/** A section of the conversation («Bloque»), by name; the export lists them in order. */
export const sectionNameSchema = z.string().min(1).brand<'SectionName'>();
export type SectionName = z.infer<typeof sectionNameSchema>;

/** SHA-256 of spec/ without diagrams.md: the same spec always gives the same export (ADR 0002). */
export const specHashSchema = z
  .string()
  .regex(/^[0-9a-f]{64}$/)
  .brand<'SpecHash'>();
export type SpecHash = z.infer<typeof specHashSchema>;
