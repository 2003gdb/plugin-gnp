export type Entity = 'contact' | 'vehicle' | 'policy' | 'quote';
export type FieldKind = 'text' | 'date' | 'number' | 'bool' | 'select';

export interface FieldDef {
  readonly entity: Entity;
  readonly field: string;
  readonly label: string;
  readonly kind: FieldKind;
  readonly max?: number | undefined;
  readonly options?: readonly (readonly [string, string])[] | undefined;
  readonly section: string;
}
