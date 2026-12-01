// The export of the spec, validated part by part (model.ts) and across parts (references.ts).
import { specShapeSchema } from './model.ts';
import { findReferenceProblems } from './references.ts';

/** Parses the export of scripts/export_simulator_data.py. Its output type is SpecModel. */
export const specModelSchema = specShapeSchema.superRefine((model, ctx) => {
  for (const problem of findReferenceProblems(model)) {
    ctx.addIssue({ code: 'custom', message: problem.message, path: [...problem.path] });
  }
});
