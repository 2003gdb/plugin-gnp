// «Condición» of a question. scripts/condition_syntax.py reads the grammar once (ADR 0002) and exports
// nested tuples; this schema turns them into a union discriminated by kind (coding standards, section
// 4.2, rule 4). Whether a name or a code exists is checked against the whole model (references.ts).
import { z } from 'zod';
import type { HandlerId } from './ids.ts';
import { classCodeSchema, fieldNameSchema, handlerIdSchema, questionIdSchema } from './ids.ts';
import { stageSchema } from './vocabulary.ts';

/** The grammar's name for the stage of the conversation in «etapa = …». */
const STAGE = 'etapa';

/** What «name = values» compares: the class codes of a question, the stage, or a condition field. */
export const equalsSubjectSchema = z
  .discriminatedUnion('kind', [
    z.strictObject({
      kind: z.literal('question'),
      question: questionIdSchema,
      codes: z.array(classCodeSchema).min(1).readonly(),
    }),
    z.strictObject({
      kind: z.literal('stage'),
      stages: z.array(stageSchema).min(1).readonly(),
    }),
    z.strictObject({
      kind: z.literal('field'),
      field: fieldNameSchema,
      values: z.array(z.string().min(1)).min(1).readonly(),
    }),
  ])
  .readonly();
export type EqualsSubject = z.infer<typeof equalsSubjectSchema>;

/** Written out because it is recursive; conditionSchema is checked against it. */
export type Condition =
  | { readonly kind: 'always' }
  | { readonly kind: 'equals'; readonly subject: EqualsSubject }
  | { readonly kind: 'handler'; readonly handler: HandlerId }
  | { readonly kind: 'carrier_requires' }
  | { readonly kind: 'auto_intake_requires' }
  | { readonly kind: 'and'; readonly nodes: readonly Condition[] }
  | { readonly kind: 'or'; readonly nodes: readonly Condition[] };

/** «igual» sorted by its subject; equalsSubjectSchema then validates and brands the values. */
type EqualsTuple =
  | { readonly kind: 'question'; readonly question: string; readonly codes: readonly string[] }
  | { readonly kind: 'stage'; readonly stages: readonly string[] }
  | { readonly kind: 'field'; readonly field: string; readonly values: readonly string[] };

function equalsInput(name: string, values: string[]): EqualsTuple {
  if (name === STAGE) {
    return { kind: 'stage', stages: values };
  }
  if (questionIdSchema.safeParse(name).success) {
    return { kind: 'question', question: name, codes: values };
  }
  return { kind: 'field', field: name, values };
}

const values = z.array(z.string().min(1)).min(1);

/** From the exported tuple, e.g. ["y", [["igual", "Q40", ["pasajeros"]], ["aseguradora"]]]. */
export const conditionSchema: z.ZodType<Condition> = z.lazy(() =>
  z.union([
    z.tuple([z.literal('siempre')]).transform((): Condition => ({ kind: 'always' })),
    z
      .tuple([z.literal('igual'), z.string().min(1), values])
      .transform(([, name, compared]) => equalsInput(name, compared))
      .pipe(equalsSubjectSchema)
      .transform((subject): Condition => ({ kind: 'equals', subject })),
    z
      .tuple([z.literal('manejador'), handlerIdSchema])
      .transform(([, handler]): Condition => ({ kind: 'handler', handler })),
    z.tuple([z.literal('aseguradora')]).transform((): Condition => ({ kind: 'carrier_requires' })),
    z.tuple([z.literal('auto')]).transform((): Condition => ({ kind: 'auto_intake_requires' })),
    z
      .tuple([z.literal('y'), z.array(conditionSchema).min(2)])
      .transform(([, nodes]): Condition => ({ kind: 'and', nodes })),
    z
      .tuple([z.literal('o'), z.array(conditionSchema).min(2)])
      .transform(([, nodes]): Condition => ({ kind: 'or', nodes })),
  ]),
);
