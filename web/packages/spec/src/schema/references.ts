// Checks between the parts of the export: every id it names exists, and no id is repeated. The shape of
// each part is checked by model.ts; scripts/spec_parameters.py checks the same references in Python
// before exporting, and these checks catch an export that does not hold to them.
import type { Condition, EqualsSubject } from './condition.ts';
import type { SpecModel } from './model.ts';
import type { FieldCaptureField, FieldCaptureQuestion } from './field-capture.ts';
import { fieldCaptureScopeProblems } from './field-capture-scopes.ts';
import type { ReferenceProblem } from './reference-problem.ts';
export type { ReferenceProblem } from './reference-problem.ts';
import {
  fieldStatusSchema,
  nextStateSchema,
  readinessStateSchema,
  roleSchema,
  stageSchema,
} from './vocabulary.ts';

type Path = readonly PropertyKey[];

/** One broken reference, with the path of the value in the export. */
/** A set of known ids and how to name one in a message: «X09 is not a handler». */
interface Lookup {
  readonly known: { has: (value: string) => boolean };
  readonly what: string;
}

interface Index {
  /** Class codes by question id. */
  readonly codes: ReadonlyMap<string, ReadonlySet<string>>;
  readonly question: Lookup;
  readonly handler: Lookup;
  readonly botMessage: Lookup;
  readonly pluginField: Lookup;
  /** The questions that list each plugin field. */
  readonly pluginFields: ReadonlyMap<string, ReadonlySet<string>>;
  readonly conditionFields: ReadonlyMap<string, ReadonlySet<string>>;
}

function indexOf(model: SpecModel): Index {
  const codes = new Map<string, ReadonlySet<string>>(
    model.questions.map((q) => [q.id, new Set(q.classes.map((c) => c.code))]),
  );
  const pluginFields = new Map<string, ReadonlySet<string>>(
    model.plugin_fields.map((f) => [f.field, new Set(f.questions)]),
  );
  return {
    codes,
    question: { known: codes, what: 'a question' },
    handler: { known: new Set<string>(model.handlers.map((h) => h.id)), what: 'a handler' },
    botMessage: {
      known: new Set<string>(model.bot_messages.map((m) => m.id)),
      what: 'a bot message',
    },
    pluginField: { known: pluginFields, what: 'a plugin field' },
    pluginFields,
    conditionFields: new Map(
      Object.entries(model.condition_fields).map(([field, values]) => [field, new Set(values)]),
    ),
  };
}

function absent(values: readonly string[], path: Path, lookup: Lookup): ReferenceProblem[] {
  return values.flatMap((value, i) =>
    lookup.known.has(value)
      ? []
      : [{ path: [...path, i], message: `${value} is not ${lookup.what}` }],
  );
}

function absentOne(value: string, path: Path, lookup: Lookup): ReferenceProblem[] {
  return lookup.known.has(value) ? [] : [{ path, message: `${value} is not ${lookup.what}` }];
}

/** Unknown handlers are reported by absentOne; known handlers must have the required scope. */
function notConversationScope(model: SpecModel, value: string, path: Path): ReferenceProblem[] {
  const found = model.handlers.find((handler) => handler.id === value);
  return found === undefined || found.scope === 'conversation'
    ? []
    : [{ path, message: `${value} does not have the scope conversation` }];
}

function codesOf(index: Index, question: string): Lookup {
  return { known: index.codes.get(question) ?? new Set(), what: `a code of ${question}` };
}

function repeated(values: readonly string[], path: Path, what: string): ReferenceProblem[] {
  return values.flatMap((value, i) =>
    values.indexOf(value) === i
      ? []
      : [{ path: [...path, i], message: `${what} ${value} is repeated` }],
  );
}

function duplicateProblems(model: SpecModel): ReferenceProblem[] {
  const ids: [string, string, readonly string[]][] = [
    ['sections', 'section', model.sections],
    ['questions', 'question', model.questions.map((q) => q.id)],
    ['questions', 'order', model.questions.map((q) => String(q.order))],
    ['handlers', 'handler', model.handlers.map((h) => h.id)],
    ['bot_messages', 'bot message', model.bot_messages.map((m) => m.id)],
    ['plugin_fields', 'plugin field', model.plugin_fields.map((f) => f.field)],
    ['profiles', 'profile', model.profiles.map((p) => p.id)],
    ['scenarios', 'scenario', model.scenarios.map((s) => s.id)],
  ];
  return ids.flatMap(([key, what, values]) => repeated(values, [key], what));
}

function questionProblems(model: SpecModel): ReferenceProblem[] {
  const sections: Lookup = { known: new Set<string>(model.sections), what: 'a section' };
  return model.questions.flatMap((q, qi) => [
    ...absentOne(q.section, ['questions', qi, 'section'], sections),
    ...q.classes.flatMap((c, ci) =>
      c.id.startsWith(`${q.id}-`)
        ? []
        : [
            {
              path: ['questions', qi, 'classes', ci, 'id'],
              message: `${c.id} is not a class of ${q.id}`,
            },
          ],
    ),
    ...repeated(
      q.classes.map((c) => c.code),
      ['questions', qi, 'classes'],
      `${q.id} code`,
    ),
  ]);
}

function equalsProblems(subject: EqualsSubject, index: Index, path: Path): ReferenceProblem[] {
  switch (subject.kind) {
    case 'question':
      return index.codes.has(subject.question)
        ? absent(subject.codes, [...path, 'codes'], codesOf(index, subject.question))
        : absentOne(subject.question, [...path, 'question'], index.question);
    case 'field': {
      const values = index.conditionFields.get(subject.field);
      return values === undefined
        ? [{ path: [...path, 'field'], message: `${subject.field} is not a condition field` }]
        : absent(subject.values, [...path, 'values'], {
            known: values,
            what: `a value of ${subject.field}`,
          });
    }
    case 'stage':
      // Stage is an enum that vocabularyProblems checks against capture.stage and issuance.stage.
      return [];
  }
}

function conditionProblems(node: Condition, index: Index, path: Path): ReferenceProblem[] {
  switch (node.kind) {
    case 'always':
    case 'carrier_requires':
    case 'auto_intake_requires':
      return [];
    case 'handler':
      return absentOne(node.handler, [...path, 'handler'], index.handler);
    case 'equals':
      return equalsProblems(node.subject, index, [...path, 'subject']);
    case 'and':
    case 'or':
      return node.nodes.flatMap((child, i) =>
        conditionProblems(child, index, [...path, 'nodes', i]),
      );
  }
}

function fieldProblems(model: SpecModel, index: Index): ReferenceProblem[] {
  const extracted = new Map(model.questions.map((q) => [q.id, new Set<string>(q.data)]));
  return [
    ...model.questions.flatMap((q, qi) =>
      q.data.flatMap((field, fi) =>
        index.pluginFields.get(field)?.has(q.id) === true
          ? []
          : [{ path: ['questions', qi, 'data', fi], message: `${field} does not list ${q.id}` }],
      ),
    ),
    ...model.plugin_fields.flatMap((f, fi) =>
      f.questions.flatMap((id, i) =>
        extracted.get(id)?.has(f.field) === true
          ? []
          : [
              {
                path: ['plugin_fields', fi, 'questions', i],
                message: `${id} does not extract ${f.field}`,
              },
            ],
      ),
    ),
    ...absent(Object.keys(model.condition_fields), ['condition_fields'], index.pluginField),
  ];
}

const at = (...path: PropertyKey[]): Path => ['parameters', ...path];

/** The parameters of X21, the interpreter and the output (CH3-50, CH3-51). */
function outputParameterProblems(model: SpecModel, index: Index): ReferenceProblem[] {
  const p = model.parameters;
  return [
    ...absentOne(p.sensitive_data.handler, at('sensitive_data', 'handler'), index.handler),
    ...absentOne(p.consent.revoke_handler, at('consent', 'revoke_handler'), index.handler),
    ...notConversationScope(model, p.consent.revoke_handler, at('consent', 'revoke_handler')),
    ...absent(p.extraction.non_text_handlers, at('extraction', 'non_text_handlers'), index.handler),
    ...p.window.template_parts.flatMap((part, i) =>
      [index.question, index.handler, index.botMessage].some((lookup) => lookup.known.has(part))
        ? []
        : [
            {
              path: at('window', 'template_parts', i),
              message: `${part} is not a question, a handler or a bot message`,
            },
          ],
    ),
  ];
}

/** The handlers and questions the parameters name. */
function parameterIdProblems(model: SpecModel, index: Index): ReferenceProblem[] {
  const p = model.parameters;
  return [
    ...absent(p.with_agent.active_handlers, at('with_agent', 'active_handlers'), index.handler),
    ...absent(
      p.agent_talking.active_handlers,
      at('agent_talking', 'active_handlers'),
      index.handler,
    ),
    ...absent(
      p.agent_talking.replying_handlers,
      at('agent_talking', 'replying_handlers'),
      index.handler,
    ),
    ...absent(
      Object.keys(p.agent_talking.handler_notices),
      at('agent_talking', 'handler_notices'),
      index.handler,
    ),
    ...absent(Object.keys(p.inbox.handler_notices), at('inbox', 'handler_notices'), index.handler),
    ...absent(
      p.correction.uncorrectable_questions,
      at('correction', 'uncorrectable_questions'),
      index.question,
    ),
    ...absent(p.issuance.questions, at('issuance', 'questions'), index.question),
    ...absent(
      p.issuance.kept_on_new_proposal,
      at('issuance', 'kept_on_new_proposal'),
      index.question,
    ),
    ...absentOne(
      p.capture.confirmation_question,
      at('capture', 'confirmation_question'),
      index.question,
    ),
    ...absentOne(p.issuance.proposal_question, at('issuance', 'proposal_question'), index.question),
    ...absentOne(
      p.issuance.carrier_status_question,
      at('issuance', 'carrier_status_question'),
      index.question,
    ),
    ...absentOne(p.consent.question, at('consent', 'question'), index.question),
    ...absent(
      p.assistant_off.pre_consent_handlers,
      at('assistant_off', 'pre_consent_handlers'),
      index.handler,
    ),
    ...outputParameterProblems(model, index),
    // readiness.no_datum_classes (CH3-63): each one is the id of a class, as scripts/spec_parameters.py
    // checks it («un ID de rama de Respuestas»).
    ...absent(p.readiness.no_datum_classes, at('readiness', 'no_datum_classes'), {
      known: new Set<string>(model.questions.flatMap((q) => q.classes.map((c) => c.id))),
      what: 'the id of a class',
    }),
  ];
}

/** The bot messages, plugin fields and classes the parameters name. */
// subjects.implicit_contact_fields: each one is extracted by a question of the channel role's context.
function implicitContactProblems(model: SpecModel): ReferenceProblem[] {
  const { context_roles, channel_role, implicit_contact_fields } = model.parameters.subjects;
  const contexts = new Set(
    Object.entries(context_roles).flatMap(([context, role]) =>
      role === channel_role ? [context] : [],
    ),
  );
  const fields = new Set<string>(
    model.questions.flatMap((q) => (contexts.has(q.context) ? q.data : [])),
  );
  return absent(implicit_contact_fields, at('subjects', 'implicit_contact_fields'), {
    known: fields,
    what: `a field of a ${channel_role} question`,
  });
}

/**
 * agent_capture.uncapturable_fields (CH3-65), as scripts/spec_parameters.py checks it: each one is a plugin
 * field that no question extracts, and every plugin field without a Contexto is in it or in
 * correction.contact_fields.
 */
function agentCaptureProblems(model: SpecModel, index: Index): ReferenceProblem[] {
  const { uncapturable_fields: uncapturable } = model.parameters.agent_capture;
  const path = at('agent_capture', 'uncapturable_fields');
  const extracted = new Set<string>(model.questions.flatMap((q) => q.data));
  const covered = new Set<string>([...uncapturable, ...model.parameters.correction.contact_fields]);
  return [
    ...absent(uncapturable, path, index.pluginField),
    ...uncapturable.flatMap((field, i) =>
      extracted.has(field)
        ? [{ path: [...path, i], message: `${field} is extracted by a question` }]
        : [],
    ),
    ...model.plugin_fields.flatMap((field) =>
      field.contexts.length === 0 && !covered.has(field.field)
        ? [
            {
              path,
              message: `${field.field} has no Contexto and is not in uncapturable_fields nor in contact_fields`,
            },
          ]
        : [],
    ),
  ];
}

/** VEH-01 references must resolve in the same canonical spec as the vehicle questions. */
function vehicleReferenceProblems(model: SpecModel, index: Index): ReferenceProblem[] {
  const reference = model.parameters.vehicle_reference;
  return [
    ...(['vehicle_question', 'identification_question'] as const).flatMap((key) =>
      absentOne(reference[key], at('vehicle_reference', key), index.question),
    ),
    ...(
      ['brand_field', 'model_field', 'year_field', 'version_field', 'transmission_field'] as const
    ).flatMap((key) => absentOne(reference[key], at('vehicle_reference', key), index.pluginField)),
  ];
}

function parameterValueProblems(model: SpecModel, index: Index): ReferenceProblem[] {
  const p = model.parameters;
  const extracted = new Set<string>(model.questions.flatMap((q) => q.data));
  return [
    ...vehicleReferenceProblems(model, index),
    ...implicitContactProblems(model),
    ...absent(p.formats.email_fields, at('formats', 'email_fields'), {
      known: extracted,
      what: 'a field a question extracts',
    }),
    ...absentOne(
      p.with_agent.in_progress_message,
      at('with_agent', 'in_progress_message'),
      index.botMessage,
    ),
    ...absentOne(
      p.correction.contact_message,
      at('correction', 'contact_message'),
      index.botMessage,
    ),
    ...absent(p.correction.contact_fields, at('correction', 'contact_fields'), index.pluginField),
    ...agentCaptureProblems(model, index),
    ...absentOne(
      p.issuance.carrier_status_field,
      at('issuance', 'carrier_status_field'),
      index.pluginField,
    ),
    ...absentOne(
      p.capture.confirmation_class,
      at('capture', 'confirmation_class'),
      codesOf(index, p.capture.confirmation_question),
    ),
    ...absentOne(
      p.issuance.accept_class,
      at('issuance', 'accept_class'),
      codesOf(index, p.issuance.proposal_question),
    ),
    ...absentOne(
      p.consent.accept_class,
      at('consent', 'accept_class'),
      codesOf(index, p.consent.question),
    ),
    ...absentOne(
      p.consent.refuse_class,
      at('consent', 'refuse_class'),
      codesOf(index, p.consent.question),
    ),
    ...absent(
      Object.keys(p.consent.buttons),
      at('consent', 'buttons'),
      codesOf(index, p.consent.question),
    ),
  ];
}

/**
 * Every value of an enum is in the list the export gives for it. A value outside the enum already fails
 * in the shape, so the enum and the list of the spec must match both ways: the spec stays the source
 * (coding standards, section 5, rule 10) and the enum gives the literal type for exhaustive switches.
 */
function uncovered(
  options: readonly string[],
  listed: readonly string[],
  where: { readonly path: Path; readonly what: string },
): ReferenceProblem[] {
  const known = new Set(listed);
  return options.flatMap((option) =>
    known.has(option)
      ? []
      : [{ path: where.path, message: `${option} is missing from ${where.what}` }],
  );
}

function vocabularyProblems(model: SpecModel): ReferenceProblem[] {
  const p = model.parameters;
  const checks: [readonly string[], readonly string[], Path, string][] = [
    [
      nextStateSchema.options,
      [...p.turn.exit_ranking, ...p.turn.marking_exits],
      ['turn'],
      'turn.exit_ranking and turn.marking_exits',
    ],
    [readinessStateSchema.options, p.readiness_states, ['readiness_states'], 'readiness_states'],
    [
      readinessStateSchema.options,
      [...p.readiness.precedence, ...p.readiness.agent_only],
      ['readiness'],
      'readiness.precedence and readiness.agent_only',
    ],
    [fieldStatusSchema.options, p.field_statuses, ['field_statuses'], 'field_statuses'],
    [
      stageSchema.options,
      [p.capture.stage, p.issuance.stage],
      ['capture'],
      'capture.stage and issuance.stage',
    ],
    [roleSchema.options, p.subjects.roles, ['subjects', 'roles'], 'subjects.roles'],
  ];
  return checks.flatMap(([options, listed, path, what]) =>
    uncovered(options, listed, { path: ['parameters', ...path], what }),
  );
}

function captureRuleFields(rule: FieldCaptureQuestion): readonly string[] {
  switch (rule.kind) {
    case 'enum':
    case 'multi_enum':
      return [rule.field];
    case 'components':
      return [...rule.requiredFields, ...rule.unknownFieldRoutes.map((route) => route.field)];
    case 'location':
      return [rule.circulationField, rule.overnightField];
    case 'combination':
      return rule.fields;
  }
}

/** The classes of a combination: of its rules (several may give one), its partial and its summary. */
function combinationCodes(rule: Extract<FieldCaptureQuestion, { kind: 'combination' }>): string[] {
  return [
    ...new Set(rule.rules.map((entry) => entry.classCode)),
    ...(rule.partialClass === undefined ? [] : [rule.partialClass]),
    ...(rule.summary === undefined ? [] : [rule.summary.classCode]),
  ];
}

/** The classes an absence of an enum takes of its own: unknownClass (Q11) and refusedClass (Q19). */
const ownAbsenceClasses = (
  rule: Extract<FieldCaptureQuestion, { kind: 'enum' }>,
): readonly string[] =>
  [rule.unknownClass, rule.refusedClass].flatMap((code) => (code === undefined ? [] : [code]));

function multiEnumCodes(
  rule: Extract<FieldCaptureQuestion, { kind: 'multi_enum' }>,
  field: FieldCaptureField | undefined,
): readonly string[] {
  const values = field?.type.kind === 'multi_enum' ? field.type.values : [];
  const scope =
    field?.type.kind === 'multi_enum'
      ? field.type.scopes?.find((entry) => entry.question === rule.question)
      : undefined;
  const own =
    scope === undefined
      ? values
      : [
          ...scope.codes.map((entry) => entry.classCode),
          ...(scope.negative === undefined ? [] : [scope.negative.classCode]),
        ];
  return [
    ...own,
    ...[rule.summaryClass, rule.unknownClass].flatMap((code) => (code === undefined ? [] : [code])),
  ];
}

function captureRuleCodes(
  rule: FieldCaptureQuestion,
  fields: readonly FieldCaptureField[],
): readonly string[] {
  switch (rule.kind) {
    case 'enum': {
      const field = fields.find((candidate) => candidate.field === rule.field);
      const values = field?.type.kind === 'enum' ? field.type.values : [];
      return [...values, ...ownAbsenceClasses(rule)];
    }
    case 'multi_enum':
      return multiEnumCodes(
        rule,
        fields.find((candidate) => candidate.field === rule.field),
      );
    case 'combination':
      return combinationCodes(rule);
    case 'components':
      return [
        rule.completeClass,
        rule.partialClass,
        ...rule.unknownFieldRoutes.map((route) => route.classCode),
      ];
    case 'location':
      return [rule.completeClass, rule.postalOnlyClass, rule.cityOnlyClass];
  }
}

function captureFieldProblems(model: SpecModel, index: Index): ReferenceProblem[] {
  return model.field_capture.fields.flatMap((field, i) => {
    const path = ['field_capture', 'fields', i];
    const type = field.type;
    const values = type.kind === 'enum' || type.kind === 'multi_enum' ? type.values : [];
    return [
      ...absentOne(field.field, [...path, 'field'], index.pluginField),
      ...repeated(values, [...path, 'type', 'values'], 'enum value'),
      ...repeated(field.noneTerms ?? [], [...path, 'noneTerms'], 'term of noneTerms'),
      ...((field.noneTerms !== undefined) === (field.admitsNone === true)
        ? []
        : [
            {
              path: [...path, 'noneTerms'],
              message: `${field.field} needs noneTerms exactly when it admits NONE`,
            },
          ]),
      ...(type.kind === 'multi_enum'
        ? absent(type.exclusiveValues, [...path, 'type', 'exclusiveValues'], {
            known: new Set(values),
            what: 'an allowed enum value',
          })
        : []),
    ];
  });
}

function captureQuestionProblems(model: SpecModel, index: Index): ReferenceProblem[] {
  const fields = model.field_capture.fields;
  const known = new Set<string>(fields.map((field) => field.field));
  return model.field_capture.questions.flatMap((rule, i) => {
    const path = ['field_capture', 'questions', i];
    const question = model.questions.find((candidate) => candidate.id === rule.question);
    const referenced = captureRuleFields(rule);
    return [
      ...absentOne(rule.question, [...path, 'question'], index.question),
      ...absent(referenced, path, { known, what: 'a field-capture field' }),
      ...absent(referenced, path, {
        known: new Set<string>(question?.data ?? []),
        what: `a field of ${rule.question}`,
      }),
      ...absent(captureRuleCodes(rule, fields), path, codesOf(index, rule.question)),
      ...captureRuleTypeProblems(rule, fields, path),
      ...captureSubjectProblems({ referenced, fields, context: question?.context, path }),
      ...(rule.kind === 'location'
        ? absentOne(rule.postalQuestion, [...path, 'postalQuestion'], index.question)
        : []),
      ...(rule.kind === 'components'
        ? repeated(rule.requiredFields, [...path, 'requiredFields'], 'required field')
        : []),
    ];
  });
}

/** The subject the Contexto of a question gives, as in the legacy contract (engine design, 3.4). */
const contextSubjects: Readonly<Record<string, string>> = {
  solicitud: 'request',
  vehiculo: 'vehicle',
};

/** A captured field is about the subject its question's Contexto gives: written twice, it must agree. */
function captureSubjectProblems(input: {
  readonly referenced: readonly string[];
  readonly fields: readonly FieldCaptureField[];
  readonly context: string | undefined;
  readonly path: Path;
}): ReferenceProblem[] {
  const expected = input.context === undefined ? undefined : contextSubjects[input.context];
  return input.referenced.flatMap((name) => {
    const field = input.fields.find((candidate) => candidate.field === name);
    return field === undefined || field.subject === expected
      ? []
      : [
          {
            path: input.path,
            message: `${name} is about ${field.subject}, but the Contexto ${String(input.context)} gives ${String(expected)}`,
          },
        ];
  });
}

type CombinationPair = Extract<
  FieldCaptureQuestion,
  { kind: 'combination' }
>['rules'][number]['when'][number];

function listPairHolds(field: FieldCaptureField, value: string, question: string): boolean {
  if (field.type.kind !== 'multi_enum') return false;
  if (field.type.scopes === undefined) return field.type.values.includes(value);
  const scope = field.type.scopes.find((entry) => entry.question === question);
  return (
    scope !== undefined &&
    [
      ...scope.codes.map((entry) => entry.value),
      ...(scope.negative === undefined ? [] : [scope.negative.value]),
    ].includes(value)
  );
}

/** A pair names a field of its combination and something that field can hold. */
function pairHolds(
  pair: CombinationPair,
  fields: readonly FieldCaptureField[],
  question: string,
): boolean {
  const field = fields.find((candidate) => candidate.field === pair.field);
  if (field === undefined) return false;
  if ('value' in pair) return field.type.kind === 'enum' && field.type.values.includes(pair.value);
  if ('includes' in pair) return listPairHolds(field, pair.includes, question);
  // CH3-62: NONE only on a field that admits it; any value and UNKNOWN on any field.
  return !('is' in pair) || pair.is !== 'NONE' || field.admitsNone === true;
}

/**
 * CAP-01 (CH3-61, CH3-62): a combination of at least two distinct fields, as
 * scripts/spec_field_capture.py checks: every pair of a rule names one of them and something it can
 * hold, and the summary names classes of the rules.
 */
function combinationProblems(
  rule: Extract<FieldCaptureQuestion, { kind: 'combination' }>,
  fields: readonly FieldCaptureField[],
  path: Path,
): ReferenceProblem[] {
  const distinct = new Set(rule.fields).size === rule.fields.length;
  const pairs = rule.rules.flatMap((entry, r) =>
    entry.when.flatMap((pair, w) =>
      rule.fields.includes(pair.field) && pairHolds(pair, fields, rule.question)
        ? []
        : [
            {
              path: [...path, 'rules', r, 'when', w],
              message: `${pair.field} cannot hold this pair in ${rule.question}`,
            },
          ],
    ),
  );
  const codes = new Set<string>(rule.rules.map((entry) => entry.classCode));
  const summary = (rule.summary?.of ?? []).filter((code) => !codes.has(code));
  return [
    ...(distinct ? [] : [{ path: [...path, 'fields'], message: 'repeated combination field' }]),
    ...(rule.partialWhen !== undefined && rule.partialClass === undefined
      ? [{ path: [...path, 'partialWhen'], message: 'partialWhen requires partialClass' }]
      : []),
    ...pairs,
    ...summary.map((code) => ({
      path: [...path, 'summary', 'of'],
      message: `${code} is not a class of a rule of ${rule.question}`,
    })),
  ];
}

function captureRuleTypeProblems(
  rule: FieldCaptureQuestion,
  fields: readonly FieldCaptureField[],
  path: Path,
): ReferenceProblem[] {
  const kindOf = (field: string) =>
    fields.find((candidate) => candidate.field === field)?.type.kind;
  const wrong = (what: string): ReferenceProblem[] => [
    { path, message: `incompatible field type for ${what}` },
  ];
  if (rule.kind === 'enum' || rule.kind === 'multi_enum')
    return kindOf(rule.field) === rule.kind ? [] : wrong(rule.question);
  if (rule.kind === 'location')
    return kindOf(rule.circulationField) === 'text' &&
      kindOf(rule.overnightField) === 'postal_location'
      ? []
      : wrong(rule.question);
  if (rule.kind === 'combination') return combinationProblems(rule, fields, path);
  return absent(
    rule.unknownFieldRoutes.map((route) => route.field),
    [...path, 'unknownFieldRoutes'],
    { known: new Set<string>(rule.requiredFields), what: 'a required component' },
  );
}

function fieldCaptureProblems(model: SpecModel, index: Index): ReferenceProblem[] {
  const capture = model.field_capture;
  const fields = {
    known: new Set<string>(capture.fields.map((field) => field.field)),
    what: 'a field-capture field',
  };
  const signals = capture.signals.flatMap((signal, i) => {
    const path = ['field_capture', 'signals', i];
    if ('questionHandler' in signal)
      return [
        ...absentOne(signal.questionHandler, [...path, 'questionHandler'], index.handler),
        ...absent(signal.questions ?? [], [...path, 'questions'], index.question),
      ];
    return [
      ...absent(signal.excludedFields, [...path, 'excludedFields'], fields),
      ...('handler' in signal
        ? absentOne(signal.handler, [...path, 'handler'], index.handler)
        : [
            ...absentOne(signal.question, [...path, 'question'], index.question),
            ...absentOne(signal.classCode, [...path, 'classCode'], codesOf(index, signal.question)),
          ]),
    ];
  });
  return [
    ...fieldCaptureScopeProblems(model),
    ...repeated(
      capture.fields.map((field) => field.field),
      ['field_capture', 'fields'],
      'field',
    ),
    ...repeated(
      capture.questions.map((rule) => rule.question),
      ['field_capture', 'questions'],
      'question',
    ),
    ...repeated(
      capture.signals.map((signal) => signal.name),
      ['field_capture', 'signals'],
      'signal',
    ),
    ...captureFieldProblems(model, index),
    ...captureQuestionProblems(model, index),
    ...signals,
  ];
}

/** Every broken reference of the export; an empty list means it holds together. */
function autoIntakeProblems(model: SpecModel, index: Index): ReferenceProblem[] {
  const base = ['auto_intake'] as const;
  const definitions = model.auto_intake.fields.map((field) => field.field);
  const problems = repeated(definitions, [...base, 'fields'], 'field');
  model.auto_intake.fields.forEach((field, position) => {
    problems.push(
      ...absentOne(field.field, [...base, 'fields', position, 'field'], index.pluginField),
    );
  });
  const seen = new Set<string>();
  model.auto_intake.requirements.forEach((entry, position) => {
    const path = [...base, 'requirements', position];
    problems.push(...absentOne(entry.question, [...path, 'question'], index.question));
    problems.push(...absentOne(entry.field, [...path, 'field'], index.pluginField));
    if (!definitions.includes(entry.field))
      problems.push({ path, message: 'auto_intake requirement has no field definition' });
    if (
      model.questions
        .find((question) => question.id === entry.question)
        ?.data.includes(entry.field) !== true
    )
      problems.push({ path, message: 'auto_intake requirement is not a field of its question' });
    const key = JSON.stringify([entry.question, entry.field, entry.subject]);
    if (seen.has(key)) problems.push({ path, message: 'auto_intake requirement is repeated' });
    seen.add(key);
    if (entry.when !== undefined) {
      problems.push(...conditionProblems(entry.when, index, [...path, 'when']));
      if (carrierDependent(entry.when))
        problems.push({ path, message: 'auto_intake cannot depend on a carrier profile' });
    }
  });
  return problems;
}

function carrierDependent(condition: Condition): boolean {
  if (condition.kind === 'carrier_requires' || condition.kind === 'auto_intake_requires')
    return true;
  return (
    (condition.kind === 'and' || condition.kind === 'or') && condition.nodes.some(carrierDependent)
  );
}

/** Every broken reference of the export, including the independent common AUTO contract. */
export function findReferenceProblems(model: SpecModel): readonly ReferenceProblem[] {
  const index = indexOf(model);
  return [
    ...duplicateProblems(model),
    ...questionProblems(model),
    ...model.questions.flatMap((q, qi) =>
      conditionProblems(q.ast, index, ['questions', qi, 'ast']),
    ),
    ...fieldProblems(model, index),
    ...parameterIdProblems(model, index),
    ...parameterValueProblems(model, index),
    ...vocabularyProblems(model),
    ...fieldCaptureProblems(model, index),
    ...autoIntakeProblems(model, index),
  ];
}
