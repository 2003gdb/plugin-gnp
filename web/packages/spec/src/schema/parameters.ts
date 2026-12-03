// The engine parameters of the spec (coding standards, section 5, rule 10), nested by the dots of their
// keys. Their shape is SCHEMA in scripts/spec_parameters.py: «list» is an array, «one» a single value,
// «map» an object from handler to value. Each item gets the brand or enum of its kind there.
import { z } from 'zod';
import {
  botMessageIdSchema,
  classCodeSchema,
  classIdSchema,
  fieldNameSchema,
  handlerIdSchema,
  questionIdSchema,
} from './ids.ts';
import {
  fieldContextSchema,
  fieldStatusSchema,
  nextStateSchema,
  noticeKindSchema,
  readinessStateSchema,
  reviewTriggerSchema,
  roleSchema,
  stageSchema,
  statusSchema,
} from './vocabulary.ts';

const exits = z.array(nextStateSchema).readonly();
const handlers = z.array(handlerIdSchema).readonly();
const questions = z.array(questionIdSchema).readonly();
const noticesByHandler = z.record(handlerIdSchema, noticeKindSchema).readonly();
const positive = z.int().positive();

/**
 * The markers of the texts that write the registered proposal in E07 (OFFER-01): only what César
 * registered (R17). The texts are spec data; the names are the contract with whoever fills them.
 */
export const OPTION_MARKERS = ['etiqueta', 'importe', 'frecuencia'] as const;
export const VERSION_MARKERS = ['numero'] as const;
/** VEH-01: public reference labels and their source, never an insurer key or an offer. */
export const VEHICLE_REFERENCE_MARKERS = ['versiones_vehiculares', 'fuentes_vehiculares'] as const;

/** Whether the markers of a text are exactly these, one by one and in this order. */
function hasExactly(text: string, markers: readonly string[]): boolean {
  const named = [...text.matchAll(/\{([^{}]+)\}/gu)].map((match) => match[1]);
  return named.length === markers.length && named.every((name, index) => name === markers[index]);
}

/**
 * A text whose markers are exactly these, in this order. scripts/spec_parameters.py checks the same
 * (text_marker_problem), and both run the cases of packages/spec/test/text-markers-cases.json.
 */
export const textWithMarkers = (key: string, markers: readonly string[]): z.ZodString =>
  z.string().refine((text) => hasExactly(text, markers), {
    error: `${key} must name {${markers.join('}, {')}}, in order`,
  });

/**
 * CH3-71: a list of words that do not count when two relations are compared. Not empty and without
 * repeats, like the export check (scripts/spec_parameters.py).
 */
const relationWordsSchema = (key: string) =>
  z
    .array(z.string().trim().min(1))
    .min(1)
    .refine((words) => new Set(words).size === words.length, {
      error: `${key} has repeated words`,
    })
    .readonly();

/** Both checks run packages/spec/test/possessive-determiners-cases.json against this schema. */
export const possessiveDeterminersSchema = relationWordsSchema('subjects.possessive_determiners');
const relationArticlesSchema = relationWordsSchema('subjects.relation_articles');
const indefiniteArticlesSchema = relationWordsSchema('subjects.indefinite_articles');

export const specParametersSchema = z
  .strictObject({
    /** The vocabularies the spec defines; references.ts checks the enums against them. */
    field_statuses: z.array(fieldStatusSchema).readonly(),
    readiness_states: z.array(readinessStateSchema).readonly(),
    subjects: z
      .strictObject({
        roles: z.array(roleSchema).readonly(),
        /** The role a context names; contexts without a role are left out. */
        context_roles: z.partialRecord(fieldContextSchema, roleSchema).readonly(),
        /** Who writes through the channel; no event assigns it (subjects.channel_role). */
        channel_role: roleSchema,
        /** Fields of the channel role's context that reach the contact without a subject. */
        implicit_contact_fields: z.array(fieldNameSchema).readonly(),
        /** The contexts whose subject is a person without a role of R15 (spec/subjects.md). */
        unroled_contexts: z.array(fieldContextSchema).readonly(),
        /** Literal words that mark a mention as another person (spec/subjects.md, CH3-67). */
        distinct_markers: z.array(z.string().trim().min(1)).min(1).readonly(),
        /** Words that do not count when two relations are compared («mi esposa», «esposa»; CH3-71). */
        possessive_determiners: possessiveDeterminersSchema,
        /** Articles that do not count when two relations are compared («una prima mía», «mi prima»; CH3-71). */
        relation_articles: relationArticlesSchema,
        /** The relation articles that introduce someone new («una prima mía»; CH3-71). */
        indefinite_articles: indefiniteArticlesSchema,
        /** The last alternative of an identity X03 when new is admissible («otra persona»; CH3-71). */
        other_person_option: z.string().trim().min(1),
        /** How an X03 names a candidate with no name nor relation, by role, without gender (CH3-71). */
        role_descriptions: z.partialRecord(roleSchema, z.string().trim().min(1)).readonly(),
        /** The notice of an ambiguous operation that can no longer come back (CH3-73). */
        identity_notice: noticeKindSchema,
      })
      .refine((subjects) => Object.values(subjects.context_roles).includes(subjects.channel_role), {
        error: 'subjects.channel_role is not the role of any context of subjects.context_roles',
        path: ['channel_role'],
      })
      .refine(
        (subjects) =>
          subjects.roles.every(
            (role) =>
              (role === subjects.channel_role) === (subjects.role_descriptions[role] === undefined),
          ),
        {
          error:
            'subjects.role_descriptions must describe every role but subjects.channel_role, and only those',
          path: ['role_descriptions'],
        },
      )
      .refine(
        (subjects) =>
          subjects.indefinite_articles.every((word) => subjects.relation_articles.includes(word)),
        {
          error: 'subjects.indefinite_articles must be words of subjects.relation_articles',
          path: ['indefinite_articles'],
        },
      )
      .readonly(),
    /** The fields whose email syntax the engine checks (formats.email_fields, V10). */
    formats: z.strictObject({ email_fields: z.array(fieldNameSchema).readonly() }).readonly(),
    /** VEH-01: reference candidates only enrich a vehicle question the engine already selected. */
    vehicle_reference: z
      .strictObject({
        max_candidates: positive,
        vehicle_question: questionIdSchema,
        identification_question: questionIdSchema,
        brand_field: fieldNameSchema,
        model_field: fieldNameSchema,
        year_field: fieldNameSchema,
        version_field: fieldNameSchema,
        transmission_field: fieldNameSchema,
        manufacturer_level: z.string().trim().min(1),
        versions_prompt: textWithMarkers(
          'vehicle_reference.versions_prompt',
          VEHICLE_REFERENCE_MARKERS,
        ),
      })
      .readonly(),
    turn: z
      .strictObject({
        exit_ranking: exits,
        marking_exits: exits,
        ending_exits: exits,
        reask_exits: exits,
        answered_statuses: z.array(statusSchema).readonly(),
        same_section_only: z.boolean(),
      })
      .readonly(),
    brevity_contract: z.strictObject({ preguntas_por_mensaje_objetivo: positive }).readonly(),
    max_clarifications_per_slot_design: positive,
    X16: z.strictObject({ max_questions_next_message: positive }).readonly(),
    X20: z.strictObject({ handoff_at: positive }).readonly(),
    with_agent: z
      .strictObject({ active_handlers: handlers, in_progress_message: botMessageIdSchema })
      .readonly(),
    agent_talking: z
      .strictObject({
        active_handlers: handlers,
        replying_handlers: handlers,
        handler_notices: noticesByHandler,
      })
      .readonly(),
    inbox: z.strictObject({ handler_notices: noticesByHandler }).readonly(),
    correction: z
      .strictObject({
        contact_fields: z.array(fieldNameSchema).readonly(),
        contact_message: botMessageIdSchema,
        uncorrectable_questions: questions,
      })
      .readonly(),
    /** The fields César never captures from the portal (capture_field, spec/subjects.md, CH3-65). */
    agent_capture: z
      .strictObject({ uncapturable_fields: z.array(fieldNameSchema).readonly() })
      .readonly(),
    capture: z
      .strictObject({
        stage: stageSchema,
        confirmation_question: questionIdSchema,
        confirmation_class: classCodeSchema,
      })
      .readonly(),
    issuance: z
      .strictObject({
        stage: stageSchema,
        questions,
        kept_on_new_proposal: questions,
        proposal_question: questionIdSchema,
        accept_class: classCodeSchema,
        carrier_status_question: questionIdSchema,
        carrier_status_field: fieldNameSchema,
        /** How each option of the registered proposal is written in E07 (OFFER-01). */
        option_text: textWithMarkers('issuance.option_text', OPTION_MARKERS),
        /** What joins those options, with a space on each side. */
        option_separator: z.string().regex(/^\S+$/u),
        /** How {folio_version} of E07 is written. */
        version_text: textWithMarkers('issuance.version_text', VERSION_MARKERS),
      })
      .readonly(),
    readiness: z
      .strictObject({
        precedence: z.array(readinessStateSchema).readonly(),
        agent_only: z.array(readinessStateSchema).readonly(),
        /** Classes that leave the data of their question without a value (CH3-63). */
        no_datum_classes: z.array(classIdSchema).readonly(),
      })
      .readonly(),
    review: z.strictObject({ triggers: z.array(reviewTriggerSchema).readonly() }).readonly(),
    consent: z
      .strictObject({
        question: questionIdSchema,
        accept_class: classCodeSchema,
        /** CH3-79: the class that refuses the notice; after data it hands the case to César for review. */
        refuse_class: classCodeSchema,
        /** CH3-79: the handler that refuses the notice or the use of the data in any turn (X22). */
        revoke_handler: handlerIdSchema,
        repeat_limit_exit: nextStateSchema,
        /** The title of the quick-reply button of each class (assistant_off). */
        buttons: z.record(classCodeSchema, z.string().min(1)).readonly(),
      })
      .readonly(),
    assistant_off: z
      .strictObject({ pre_consent_handlers: handlers, consent_notice: noticeKindSchema })
      .readonly(),
    /** The wait of the server before a turn (D-09); the engine never reads it. */
    message_burst: z
      .strictObject({ quiet_seconds: positive, max_seconds: positive })
      .refine((burst) => burst.max_seconds > burst.quiet_seconds, {
        error: 'message_burst.max_seconds is not greater than message_burst.quiet_seconds',
      })
      .readonly(),
    /** The attempts of the server at an incoming event, and César's notice when they run out. */
    inbound: z.strictObject({ max_attempts: positive, failed_notice: noticeKindSchema }).readonly(),
    /** How long a send of unknown outcome waits for a status before César is told (delivery). */
    delivery: z
      .strictObject({ unconfirmed_seconds: positive, unconfirmed_notice: noticeKindSchema })
      .readonly(),
    /** X21 when the server covers or erases sensitive data (sensitive_data). */
    sensitive_data: z.strictObject({ handler: handlerIdSchema }).readonly(),
    /** Handlers the channel or the system raise, never the interpreter (R04). */
    extraction: z
      .strictObject({
        non_text_handlers: handlers,
        /** The longest evidence quote of field capture, in code points (field-capture). */
        max_quote_characters: positive,
      })
      .readonly(),
    /** What every text of the bot keeps to (output). */
    output: z
      .strictObject({
        max_characters: positive,
        forbidden_promises: z.array(z.string().min(1)).min(1).readonly(),
      })
      .readonly(),
    /** The parts that may go out with the 24-hour window closed, each with its template (output). */
    window: z
      .strictObject({
        template_parts: z
          .array(z.union([questionIdSchema, handlerIdSchema, botMessageIdSchema]))
          .readonly(),
      })
      .readonly(),
  })
  .readonly();
/** Named SpecParameters so as not to hide TypeScript's Parameters<T>. */
export type SpecParameters = z.infer<typeof specParametersSchema>;
