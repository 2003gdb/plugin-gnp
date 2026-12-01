import { z } from 'zod';
import { classCodeSchema, fieldNameSchema, handlerIdSchema, questionIdSchema } from './ids.ts';
import type { ClassCode, FieldName, QuestionId } from './ids.ts';
import type { FieldStatus } from './vocabulary.ts';

const text = z.string().trim().min(1);
const values = z.array(text).min(1).readonly();

/** CH3-78: a question owns its codes of a shared list, with literal correction terms. */
const listScope = z.strictObject({
  question: questionIdSchema,
  prompt: text.optional(),
  codes: z
    .array(
      z.strictObject({ value: text, classCode: classCodeSchema, terms: z.array(text).readonly() }),
    )
    .min(1)
    .readonly(),
  negative: z.strictObject({ value: text, classCode: classCodeSchema }).optional(),
});
export type FieldCaptureListScope = z.infer<typeof listScope>;

/** Field meanings and constraints originate in spec/field-capture.md, not in a provider prompt. */
export const fieldCaptureTypeSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('text') }),
  z.strictObject({ kind: z.literal('year') }),
  z.strictObject({ kind: z.literal('boolean') }),
  z.strictObject({ kind: z.literal('postal_location') }),
  z.strictObject({ kind: z.literal('enum'), values }),
  z.strictObject({
    kind: z.literal('multi_enum'),
    values,
    exclusiveValues: z.array(text).readonly(),
    scopes: z.array(listScope).min(1).readonly().optional(),
  }),
]);
export type FieldCaptureType = z.infer<typeof fieldCaptureTypeSchema>;

export const fieldCaptureFieldSchema = z.strictObject({
  field: fieldNameSchema,
  type: fieldCaptureTypeSchema,
  subject: z.literal('request'),
  prompt: text,
  /**
   * F1b (CH3-59), X07: how {dato_y_formato_esperado} names this field when its value has an invalid
   * format. Its presence is also what makes the engine apply X07 to the field.
   */
  invalidFormatText: text.optional(),
  /**
   * CAP-01 cut 2 (CH3-62, CH3-70): the field admits the declared negative NONE, when it is active in the
   * awaited question. The catalog explicitly names the fields (Q13 and Q14).
   */
  admitsNone: z.literal(true).optional(),
  /**
   * CH3-70 (46680d3, a465f0a): the terms that name this field, each with its gender and number forms.
   * Outside the active fields, a correction to NONE needs a quote with one of them, as whole words, or
   * the whole current value; otherwise negative_not_directed. Present exactly when admitsNone is.
   */
  noneTerms: z.array(text).min(1).readonly().optional(),
});
export type FieldCaptureField = z.infer<typeof fieldCaptureFieldSchema>;

const base = {
  question: questionIdSchema,
  /**
   * CAP-01: the question entered the catalog in a cut of CAP-01, so a conversation in field mode may
   * have answered it in the legacy stage before. Answered without the catalog mark, it stays settled.
   */
  legacyAnswersSettled: z.literal(true).optional(),
  /**
   * The question is part of the core the field-mode readiness requires to quote (the #108 questions).
   * A question of a CAP-01 cut counts only when the profile requires its fields (CH3-61).
   */
  readinessCore: z.literal(true).optional(),
};
export const fieldCaptureQuestionSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    ...base,
    kind: z.literal('enum'),
    field: fieldNameSchema,
    /**
     * CAP-01 (Q11): the class an UNKNOWN of the field gives, as an absence with a class of its own (F1b):
     * no X01, and no value is created from the class.
     */
    unknownClass: classCodeSchema.optional(),
    /**
     * CH3-74 (Q19): the class a REFUSED of the field gives, as a refusal with a class of its own: no X02,
     * and the field stays REFUSED. The mirror of unknownClass.
     */
    refusedClass: classCodeSchema.optional(),
  }),
  z.strictObject({
    ...base,
    kind: z.literal('components'),
    requiredFields: z.array(fieldNameSchema).min(1).readonly(),
    completeClass: classCodeSchema,
    partialClass: classCodeSchema,
    unknownFieldRoutes: z
      .array(z.strictObject({ field: fieldNameSchema, classCode: classCodeSchema }))
      .readonly(),
  }),
  z.strictObject({
    ...base,
    kind: z.literal('multi_enum'),
    field: fieldNameSchema,
    summaryClass: classCodeSchema.optional(),
    /** CH3-78: provisional Q36 advice route, without writing an absence into its shared list. */
    unknownClass: classCodeSchema.optional(),
  }),
  /**
   * CAP-01 (CH3-61, Q12): classes derived from the current values of several fields. Each rule gives its
   * class when all its pairs hold; the default partial needs exactly one value (Q12), while missing_field needs a settled component and another missing one (Q14).
   */
  z.strictObject({
    ...base,
    kind: z.literal('combination'),
    fields: z.array(fieldNameSchema).min(2).readonly(),
    rules: z
      .array(
        z.strictObject({
          classCode: classCodeSchema,
          when: z
            .array(
              z.union([
                z.strictObject({ field: fieldNameSchema, value: text }),
                /** CH3-62: any value (a text field); NONE is not a value. */
                z.strictObject({ field: fieldNameSchema, hasValue: z.literal(true) }),
                /** CH3-78: membership of a code in a shared or ordinary list. */
                z.strictObject({ field: fieldNameSchema, includes: text }),
                /** CH3-62: the declared negative, or the unknown absence (incierto). */
                z.strictObject({ field: fieldNameSchema, is: z.enum(['NONE', 'UNKNOWN']) }),
              ]),
            )
            .min(1)
            .readonly(),
        }),
      )
      .min(1)
      .readonly(),
    /** The class when exactly one field has a value (Q12). */
    partialClass: classCodeSchema.optional(),
    /** CH3-77: with a value and a still missing field (Q14); absences already settle their field. */
    partialWhen: z.literal('missing_field').optional(),
    /** CH3-62: a summary class that joins when `atLeast` of the classes it names are there (varios). */
    summary: z
      .strictObject({
        classCode: classCodeSchema,
        of: z.array(classCodeSchema).min(2).readonly(),
        atLeast: z.int().min(2),
      })
      .optional(),
  }),
  z.strictObject({
    ...base,
    kind: z.literal('location'),
    circulationField: fieldNameSchema,
    overnightField: fieldNameSchema,
    completeClass: classCodeSchema,
    postalOnlyClass: classCodeSchema,
    cityOnlyClass: classCodeSchema,
    postalQuestion: questionIdSchema,
    /** The class of the postal question when the overnight code stays unknown (Q09-04, sin_dato). */
    postalUnknownClass: classCodeSchema,
  }),
]);
export type FieldCaptureQuestion = z.infer<typeof fieldCaptureQuestionSchema>;

export const fieldCaptureSignalSchema = z.union([
  z.strictObject({
    name: text,
    description: text,
    question: questionIdSchema,
    classCode: classCodeSchema,
    excludedFields: z.array(fieldNameSchema).readonly().default([]),
    /** F1b: the route also counts as one time of this handler (borrowed_postal_code → X20). */
    countsTowards: handlerIdSchema.optional(),
  }),
  z.strictObject({
    name: text,
    description: text,
    handler: handlerIdSchema,
    excludedFields: z.array(fieldNameSchema).readonly().default([]),
  }),
  /**
   * F1b (CH3-59): a handler of scope «pregunta» (X03, X09, X20) that the engine cannot derive from the
   * fields. It acts on the question of the signal's field, or on the awaited question; `questions`
   * limits where it acts. `excludes`: nothing, the active fields of that question (bare_yes_no) or
   * the signal's own field (misrepresentation).
   */
  z.strictObject({
    name: text,
    description: text,
    questionHandler: handlerIdSchema,
    requiresField: z.boolean(),
    excludes: z.enum(['none', 'question_fields', 'signal_field']),
    questions: z.array(questionIdSchema).readonly().optional(),
  }),
]);
export type FieldCaptureSignal = z.infer<typeof fieldCaptureSignalSchema>;

/** The fields a signal always excludes; a question signal excludes by its `excludes` (F1b) instead. */
export function staticExcludedFields(signal: FieldCaptureSignal): readonly FieldName[] {
  return 'excludedFields' in signal ? signal.excludedFields : [];
}

/** Whether a signal decides what its turn may record, so the turn fails if the signal fails (F7). */
export function signalExcludesFields(signal: FieldCaptureSignal): boolean {
  return 'excludes' in signal ? signal.excludes !== 'none' : signal.excludedFields.length > 0;
}

export const fieldCaptureSchema = z.strictObject({
  fields: z.array(fieldCaptureFieldSchema).readonly(),
  questions: z.array(fieldCaptureQuestionSchema).readonly(),
  signals: z.array(fieldCaptureSignalSchema).readonly(),
});
export type FieldCapture = z.infer<typeof fieldCaptureSchema>;

/** The model observes raw text or an explicit set; normalization stays outside the model. */
function observationValueSchema(setSchema: z.ZodReadonly<z.ZodArray<z.ZodString>>) {
  return z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('value'), text }),
    z.strictObject({ kind: z.literal('values'), values: setSchema }),
    z.strictObject({ kind: z.literal('UNKNOWN') }),
    z.strictObject({ kind: z.literal('REFUSED') }),
    /**
     * CH3-62, CH3-70: the declared negative («nada de eso», «no tiene modificaciones»), with its quote.
     * A value, not an absence; the engine keeps it only on an active field that admits it (R13).
     */
    z.strictObject({ kind: z.literal('NONE') }),
  ]);
}
export const fieldCaptureObservedValueSchema = observationValueSchema(values);
/** The observation envelope also carries an explicit empty scoped correction; boundaries constrain its operation. */
export const fieldCaptureObservationValueSchema = observationValueSchema(z.array(text).readonly());

export type FieldCaptureObservedValue = z.infer<typeof fieldCaptureObservedValueSchema>;

/**
 * The absent postal code of a place whose locality is kept (CH3-58): UNKNOWN is asked once more
 * (askedAgain records that it was), REFUSED is not asked again (X02).
 */
export type PostalCodeAbsence =
  { readonly absent: 'UNKNOWN'; readonly askedAgain: boolean } | { readonly absent: 'REFUSED' };

/**
 * The normalized form of a stored value. Text is the general form; a postal place uses the structured
 * form only when its code is absent, so a normal place stays text, as the portal's capture_field
 * stores it.
 */
export type NormalizedFieldValue =
  | { readonly kind: 'text'; readonly text: string }
  | {
      readonly kind: 'postal_location';
      readonly locality: string;
      readonly postalCode: PostalCodeAbsence;
    }
  /** CH3-62: the declared negative of a field (NONE), kept as a value; its original is the quote. */
  | { readonly kind: 'none' };

/** Trusted local compilation context; providers must not send all stored values to the model. */
export interface FieldCaptureSnapshot {
  readonly mode: 'fields';
  /** CH3-78: an absence belongs to a question scope, never to the shared list fact. */
  readonly scopedListAbsences?: readonly {
    readonly question: QuestionId;
    readonly kind: 'UNKNOWN' | 'REFUSED';
  }[];
  readonly facts: readonly {
    readonly field: FieldName;
    readonly subject:
      | { readonly kind: 'request' }
      | { readonly kind: 'person'; readonly person: string }
      | { readonly kind: 'vehicle'; readonly vehicle: string };
    readonly value:
      | {
          readonly kind: 'value';
          readonly original: string;
          readonly normalized: NormalizedFieldValue;
        }
      | { readonly kind: 'UNKNOWN' | 'REFUSED' | 'NOT_APPLICABLE' };
    readonly status: FieldStatus;
  }[];
  readonly questions: readonly {
    readonly question: QuestionId;
    readonly state: { readonly kind: string; readonly classes?: readonly ClassCode[] };
  }[];
  /** The questions the conversation awaits: a question signal without a field acts on one (F1b). */
  readonly awaiting: readonly QuestionId[];
  /**
   * CH3-70 (46680d3): the fields where a correction to NONE fits outside the active ones: a field that
   * admits NONE and whose current version the client declared, a value or an absence he said. The
   * engine computes it from the state; the request carries it as field names only.
   */
  readonly noneCorrectable: readonly FieldName[];
}

/** A wire ownership tag names only a declared scope; omission retains older format2 observations. */
export function observationScopeAllowed(
  spec: { readonly field_capture: { readonly fields: readonly FieldCaptureField[] } },
  field: FieldName,
  scope: QuestionId | undefined,
): boolean {
  if (scope === undefined) return true;
  const definition = spec.field_capture.fields.find((entry) => entry.field === field);
  return (
    definition?.type.kind === 'multi_enum' &&
    definition.type.scopes?.some((entry) => entry.question === scope) === true
  );
}
