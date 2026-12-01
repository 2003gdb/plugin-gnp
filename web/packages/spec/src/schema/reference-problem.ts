/** A structural reference error; values from a document or customer never enter the message. */
export interface ReferenceProblem {
  readonly path: readonly PropertyKey[];
  readonly message: string;
}
