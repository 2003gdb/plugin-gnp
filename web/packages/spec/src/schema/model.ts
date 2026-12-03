// The shape of the export of scripts/export_simulator_data.py, key by key (engine design, section 8).
// Objects are strict: a key the export adds or drops fails here until the schema follows it.
import { z } from 'zod';
import { fieldCaptureSchema } from './field-capture.ts';
import { autoIntakeSchema } from './auto-intake.ts';
import { conditionSchema } from './condition.ts';
import {
  botMessageIdSchema,
  classCodeSchema,
  classIdSchema,
  fieldNameSchema,
  handlerIdSchema,
  policyRuleIdSchema,
  profileIdSchema,
  questionIdSchema,
  ruleIdSchema,
  scenarioIdSchema,
  sectionNameSchema,
  specHashSchema,
} from './ids.ts';
import { specParametersSchema } from './parameters.ts';
import {
  fieldContextSchema,
  handlerScopeSchema,
  handlerStatusSchema,
  nextStateSchema,
  questionContextSchema,
  questionTypeSchema,
} from './vocabulary.ts';

const text = z.string().min(1);

/** «Datos a extraer» comes as one field per line. */
const fieldLinesSchema = z
  .string()
  .transform((lines) =>
    lines
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line !== ''),
  )
  .pipe(z.array(fieldNameSchema))
  .readonly();

export const answerClassSchema = z
  .strictObject({
    id: classIdSchema,
    code: classCodeSchema,
    example: text,
    action: text,
    next: nextStateSchema,
    reply: text,
  })
  .readonly();
export type AnswerClass = z.infer<typeof answerClassSchema>;

export const questionSchema = z
  .strictObject({
    id: questionIdSchema,
    order: z.int().positive(),
    section: sectionNameSchema,
    text,
    /** The original text of «Condición»; ast is what the engine evaluates. */
    condition: text,
    ast: conditionSchema,
    type: questionTypeSchema,
    context: questionContextSchema,
    data: fieldLinesSchema,
    notes: text,
    why: text,
    /** «Reglas documentales»: the policy rules (RP) behind the question (handoff_minimum, R26). */
    policy_rules: z.array(policyRuleIdSchema).readonly(),
    classes: z.array(answerClassSchema).min(1).readonly(),
  })
  .readonly();
export type Question = z.infer<typeof questionSchema>;

export const handlerSchema = z
  .strictObject({
    id: handlerIdSchema,
    title: text,
    status: handlerStatusSchema,
    action: text,
    message: text,
    exit: nextStateSchema,
    forbidden: text,
    scope: handlerScopeSchema,
    sends_text: z.boolean(),
  })
  .readonly();
export type Handler = z.infer<typeof handlerSchema>;

export const ruleSchema = z
  .strictObject({ topic: text, instruction: text, control: text })
  .readonly();
export type Rule = z.infer<typeof ruleSchema>;

export const botMessageSchema = z
  .strictObject({
    id: botMessageIdSchema,
    title: text,
    text,
    when: text,
    needs_template: z.boolean(),
  })
  .readonly();
export type BotMessage = z.infer<typeof botMessageSchema>;

export const pluginFieldSchema = z
  .strictObject({
    field: fieldNameSchema,
    label: text,
    questions: z.array(questionIdSchema).readonly(),
    contexts: z.array(fieldContextSchema).readonly(),
    origin: text,
  })
  .readonly();
export type PluginField = z.infer<typeof pluginFieldSchema>;

export const profileSchema = z
  .strictObject({ id: profileIdSchema, carrier: text, production_enabled: z.boolean() })
  .readonly();
export type Profile = z.infer<typeof profileSchema>;

export const scenarioSchema = z
  .strictObject({
    id: scenarioIdSchema,
    title: text,
    input: text,
    extract: text,
    ask: text,
    skip: text,
    expected: text,
    assertion: text,
  })
  .readonly();
export type Scenario = z.infer<typeof scenarioSchema>;

/** The export without the checks between its parts, which spec-model.ts adds. */
export const specShapeSchema = z
  .strictObject({
    spec_hash: specHashSchema,
    /** The counts the table of spec/README.md declares; the loader compares them with the model. */
    expected_counts: z
      .strictObject({
        questions: z.int().positive(),
        classes: z.int().positive(),
        handlers: z.int().positive(),
        scenarios: z.int().positive(),
      })
      .readonly(),
    parameters: specParametersSchema,
    rules: z.record(ruleIdSchema, ruleSchema).readonly(),
    sections: z.array(sectionNameSchema).min(1).readonly(),
    questions: z.array(questionSchema).min(1).readonly(),
    handlers: z.array(handlerSchema).min(1).readonly(),
    bot_messages: z.array(botMessageSchema).readonly(),
    /** The fields that «field = values» conditions compare, with their values. */
    condition_fields: z.record(fieldNameSchema, z.array(text).min(1).readonly()).readonly(),
    plugin_fields: z.array(pluginFieldSchema).min(1).readonly(),
    field_capture: fieldCaptureSchema.default({ fields: [], questions: [], signals: [] }),
    auto_intake: autoIntakeSchema.default({
      branch: 'AUTO',
      version: 1,
      fields: [],
      requirements: [],
    }),
    profiles: z.array(profileSchema).min(1).readonly(),
    scenarios: z.array(scenarioSchema).readonly(),
  })
  .readonly();
/** The spec as the engine consumes it: the output of specModelSchema. */
export type SpecModel = z.infer<typeof specShapeSchema>;
