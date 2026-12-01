import type { FieldCaptureField, FieldCaptureListScope } from './field-capture.ts';
import type { SpecModel } from './model.ts';
import type { ReferenceProblem } from './reference-problem.ts';

type Path = readonly (string | number)[];

interface ScopeInput {
  readonly model: SpecModel;
  readonly field: FieldCaptureField;
  readonly scope: FieldCaptureListScope;
  readonly path: Path;
}

function codeProblems(
  model: SpecModel,
  scope: FieldCaptureListScope,
  path: Path,
): ReferenceProblem[] {
  const question = model.questions.find((entry) => entry.id === scope.question);
  const allowed = new Set(question?.classes.map((entry) => entry.code) ?? []);
  const codes = [...scope.codes, ...(scope.negative === undefined ? [] : [scope.negative])];
  return codes.flatMap((entry, index) =>
    allowed.has(entry.classCode)
      ? []
      : [
          {
            path: [...path, 'codes', index],
            message: `${entry.classCode} is not a class of ${scope.question}`,
          },
        ],
  );
}

function combinationMappingProblems(input: ScopeInput): ReferenceProblem[] {
  const { model, field, scope, path } = input;
  const rule = model.field_capture.questions.find((entry) => entry.question === scope.question);
  if (rule?.kind !== 'combination') return [];
  const codes = [...scope.codes, ...(scope.negative === undefined ? [] : [scope.negative])];
  return codes.flatMap((code) =>
    rule.rules.some(
      (entry) =>
        entry.classCode === code.classCode &&
        entry.when.some(
          (pair) =>
            pair.field === field.field && 'includes' in pair && pair.includes === code.value,
        ),
    )
      ? []
      : [
          {
            path,
            message: `${code.value} and ${code.classCode} must match an includes rule of ${scope.question}`,
          },
        ],
  );
}

function repeatedClassProblems(scope: FieldCaptureListScope, path: Path): ReferenceProblem[] {
  const codes = [
    ...scope.codes.map((entry) => entry.classCode),
    ...(scope.negative === undefined ? [] : [scope.negative.classCode]),
  ];
  return new Set(codes).size === codes.length
    ? []
    : [{ path, message: 'repeated class within one list scope' }];
}

function scopeProblems(input: ScopeInput): ReferenceProblem[] {
  const { model, field, scope, path } = input;
  const question = model.questions.find((entry) => entry.id === scope.question);
  const rule = model.field_capture.questions.find((entry) => entry.question === scope.question);
  const extracts =
    rule?.kind === 'multi_enum'
      ? rule.field === field.field
      : rule?.kind === 'combination' && rule.fields.includes(field.field);
  return [
    ...(question?.data.includes(field.field) === true && extracts
      ? []
      : [
          {
            path: [...path, 'question'],
            message: `${scope.question} does not own a scope of ${field.field}`,
          },
        ]),
    ...repeatedClassProblems(scope, path),
    ...codeProblems(model, scope, path),
    ...combinationMappingProblems(input),
    ...scope.codes.flatMap((code, index) =>
      new Set(code.terms).size === code.terms.length
        ? []
        : [{ path: [...path, 'codes', index, 'terms'], message: 'repeated scope term' }],
    ),
  ];
}

function fieldProblems(
  model: SpecModel,
  field: FieldCaptureField,
  index: number,
): ReferenceProblem[] {
  if (field.type.kind !== 'multi_enum' || field.type.scopes === undefined) return [];
  const { scopes, values, exclusiveValues } = field.type;
  const path = ['field_capture', 'fields', index, 'type', 'scopes'];
  const codes = scopes.flatMap((scope) => [
    ...scope.codes.map((entry) => entry.value),
    ...(scope.negative === undefined ? [] : [scope.negative.value]),
  ]);
  const owners = scopes.map((scope) => scope.question);
  return [
    ...(exclusiveValues.length === 0
      ? []
      : [{ path, message: 'a scoped list has no globally exclusive codes' }]),
    ...(new Set(owners).size === owners.length
      ? []
      : [{ path, message: 'repeated scope question' }]),
    ...(new Set(codes).size === codes.length
      ? []
      : [{ path, message: 'a list code belongs to exactly one scope' }]),
    ...(codes.length === values.length && codes.every((code) => values.includes(code))
      ? []
      : [{ path, message: 'scope codes must cover exactly the list vocabulary' }]),
    ...scopes.flatMap((scope, position) =>
      scopeProblems({ model, field, scope, path: [...path, position] }),
    ),
  ];
}

/** CH3-78: the Python reader and fullSpec Zod boundary validate the same list ownership metadata. */
export function fieldCaptureScopeProblems(model: SpecModel): ReferenceProblem[] {
  return model.field_capture.fields.flatMap((field, index) => fieldProblems(model, field, index));
}
