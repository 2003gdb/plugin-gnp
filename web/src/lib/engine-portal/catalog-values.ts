import type { CaptureCatalogField } from '@insurance-agent-platform/contracts';
import { z } from 'zod';
import type { PortalResult } from './result';

const textValue = z.object({ kind: z.literal('text'), text: z.string() });

function scalarAllowed(type: CaptureCatalogField['type'], text: string): boolean {
  if (type.kind === 'enum') return type.values.includes(text);
  if (type.kind === 'boolean') return text === 'true' || text === 'false';
  if (type.kind === 'year') return /^[1-9]\d{3}$/u.test(text);
  if (type.kind === 'date') return z.iso.date().safeParse(text).success;
  if (type.kind === 'email') return z.email().safeParse(text).success;
  if (type.kind === 'postal_code') return /^\d{5}$/u.test(text);
  return true;
}

function legalSet(field: CaptureCatalogField, selected: readonly string[]): boolean {
  if (field.type.kind !== 'multi_enum') return false;
  const type = field.type;
  if (selected.length === 0 || new Set(selected).size !== selected.length) return false;
  if (selected.some((code) => !type.values.includes(code))) return false;
  if (selected.length > 1 && selected.some((code) => type.exclusiveValues.includes(code)))
    return false;
  return (type.scopes ?? []).every((scope) => {
    const negative = scope.negative?.value;
    return (
      negative === undefined ||
      !selected.includes(negative) ||
      !scope.codes.some((code) => selected.includes(code.value))
    );
  });
}

/** Lists use the documented JSON array of canonical codes, never CSV or an inferred absence. */
export function catalogInput(
  field: CaptureCatalogField | undefined,
  value: string,
): PortalResult<string> {
  const text = value.trim();
  if (text === '') return { ok: false, error: 'invalid_data' };
  if (field === undefined) return { ok: true, value: text };
  const type = field.type;
  if (!scalarAllowed(type, text)) return { ok: false, error: 'invalid_data' };
  if (type.kind !== 'multi_enum') return { ok: true, value: text };
  try {
    const json: unknown = JSON.parse(text);
    const selected = z.array(z.string()).safeParse(json);
    if (!selected.success || !legalSet(field, selected.data))
      return { ok: false, error: 'invalid_data' };
    return {
      ok: true,
      value: JSON.stringify(type.values.filter((code) => selected.data.includes(code))),
    };
  } catch {
    return { ok: false, error: 'invalid_data' };
  }
}

/** A pre-catalog free-text list is not silently replaced with unchecked boxes. */
export function currentList(
  field: CaptureCatalogField,
  normalized: unknown,
): PortalResult<readonly string[]> {
  if (field.type.kind !== 'multi_enum') return { ok: false, error: 'invalid_data' };
  if (normalized === null || normalized === undefined) return { ok: true, value: [] };
  const parsed = textValue.safeParse(normalized);
  if (!parsed.success) return { ok: false, error: 'invalid_data' };
  const value = catalogInput(field, parsed.data.text);
  if (!value.ok) return value;
  const codes: unknown = JSON.parse(value.value);
  return { ok: true, value: z.array(z.string()).parse(codes) };
}

export function scalarCurrent(normalized: unknown): string {
  const parsed = textValue.safeParse(normalized);
  return parsed.success ? parsed.data.text : '';
}

export function formCatalogValue(
  field: CaptureCatalogField | undefined,
  form: FormData,
): PortalResult<string> {
  if (field?.type.kind === 'multi_enum') {
    const selected = form.getAll('codes');
    if (!selected.every((value) => typeof value === 'string'))
      return { ok: false, error: 'invalid_data' };
    return catalogInput(field, JSON.stringify(selected));
  }
  const value = form.get('value');
  return typeof value === 'string'
    ? catalogInput(field, value)
    : { ok: false, error: 'invalid_data' };
}
