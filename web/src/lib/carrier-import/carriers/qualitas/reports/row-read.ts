// Cell readers for Quálitas rows: each pushes a PII-free row error and returns null when invalid.
import { cellValue, type TableRow } from '../../../core/table.ts';
import { parseCalendarDate, parseMoneyCentavos } from '../../../core/values.ts';
import type { MoneyCentavos, Read, RowError } from '../../../types.ts';

export interface RowCtx {
  readonly row: TableRow;
  readonly indices: ReadonlyMap<string, number>;
  readonly errors: RowError[];
}

export function text(ctx: RowCtx, field: string): string {
  return cellValue(ctx.row, ctx.indices, field).trim();
}

export function textOrNull(ctx: RowCtx, field: string): string | null {
  const value = text(ctx, field);
  return value === '' ? null : value;
}

function fail(ctx: RowCtx, field: string, code: string): null {
  ctx.errors.push({ row: ctx.row.rowNumber, column: field, code });
  return null;
}

/** Cell checked by one of the id parsers in `ids.ts`. */
export function ident(
  ctx: RowCtx,
  field: string,
  parse: (raw: string) => Read<string>,
): string | null {
  const parsed = parse(cellValue(ctx.row, ctx.indices, field));
  return parsed.ok ? parsed.value : fail(ctx, field, parsed.code);
}

export function date(ctx: RowCtx, field: string): string | null {
  const parsed = parseCalendarDate(cellValue(ctx.row, ctx.indices, field));
  return parsed.ok ? parsed.value : fail(ctx, field, parsed.code);
}

export function money(ctx: RowCtx, field: string): MoneyCentavos | null {
  const parsed = parseMoneyCentavos(cellValue(ctx.row, ctx.indices, field));
  return parsed.ok ? parsed.value : fail(ctx, field, parsed.code);
}

/** Name cell that must not be empty (U+FFFD from the source is kept as-is). */
export function requiredText(ctx: RowCtx, field: string): string | null {
  const value = text(ctx, field);
  return value === '' ? fail(ctx, field, 'empty') : value;
}
