// Figures out how a spreadsheet is organised: where the header row is, which
// rows hold data and which column is which field. It looks at the header text
// and at the values themselves (an RFC looks like an RFC whatever the header says).
import { COMPOSITE_FIELDS, FIELDS, FIELD_BY_KEY } from "../fields";
import {
  RE_CURP, RE_EMAIL, RE_PLACAS, RE_RFC, RE_VIN, canonicalBrand, canonicalEstado, findBrand, norm, normalizeCP,
  normalizePhone, parseDate, upperId,
} from "../mx";
import { matchOption } from "./normalize";
import type { Sheet } from "./parse";

export type Target = { key: string; label: string; group: string };

export const TARGETS: Target[] = [
  ...FIELDS.map((f) => ({ key: f.key, label: f.label, group: f.entity === "cliente" ? `Cliente: ${f.group}` : f.group })),
  ...COMPOSITE_FIELDS.map((c) => ({ key: c.key, label: c.label, group: "Columnas combinadas" })),
];

const ALIASES: Record<string, string[]> = {
  ...Object.fromEntries(FIELDS.map((f) => [f.key, f.excelAliases.map(norm)])),
  ...Object.fromEntries(COMPOSITE_FIELDS.map((c) => [c.key, c.excelAliases.map(norm)])),
};

export type ColumnGuess = {
  index: number;
  header: string;
  samples: string[];
  field: string; // "" = ignore
  confidence: number; // 0..1
  reason: string;
};

export type SheetAnalysis = {
  name: string;
  rows: string[][]; // rows used (transposed if the sheet was a vertical form)
  transposed: boolean;
  headerRow: number; // -1 when the sheet has no header
  dataRows: number[]; // indexes into rows
  columns: ColumnGuess[];
  score: number;
};

// ---------------------------------------------------------------- header text
function headerScore(header: string, key: string): number {
  const h = norm(header);
  if (!h) return 0;
  let best = 0;
  const hw = ` ${h} `;
  for (const a of ALIASES[key] ?? []) {
    if (h === a) return 1;
    if (hw.includes(` ${a} `)) {
      const extra = h.split(" ").length - a.split(" ").length;
      best = Math.max(best, Math.max(0.55, 0.85 - extra * 0.08));
    } else if (h.length >= 3 && ` ${a} `.includes(hw)) {
      best = Math.max(best, 0.7);
    } else {
      const ht = new Set(h.split(" ")), at = new Set(a.split(" "));
      const inter = [...ht].filter((t) => at.has(t)).length;
      const j = inter / new Set([...ht, ...at]).size;
      if (j >= 0.5) best = Math.max(best, 0.6 * j);
    }
  }
  return best;
}

function bestHeaderMatch(header: string): number {
  let best = 0;
  for (const t of TARGETS) best = Math.max(best, headerScore(header, t.key));
  return best;
}

// ---------------------------------------------------------------- values
const LETTERS = /^[a-zñ ]+$/;
const thisYear = new Date().getFullYear();

type Test = (v: string, n: string) => boolean;
const TESTS: Record<string, Test> = {
  nombre: (_v, n) => LETTERS.test(n) && n.split(" ").length <= 3,
  apellidoPaterno: (_v, n) => LETTERS.test(n) && n.split(" ").length <= 3,
  apellidoMaterno: (_v, n) => LETTERS.test(n) && n.split(" ").length <= 3,
  _apellidos: (_v, n) => LETTERS.test(n) && n.split(" ").length >= 2 && n.split(" ").length <= 4,
  _nombreCompleto: (_v, n) => LETTERS.test(n) && n.split(" ").length >= 2,
  fechaNacimiento: (v) => {
    const d = parseDate(v);
    return !!d && +d.slice(0, 4) > 1920 && +d.slice(0, 4) <= thisYear - 15;
  },
  inicioVigencia: (v) => {
    const d = parseDate(v);
    return !!d && +d.slice(0, 4) >= thisYear - 3;
  },
  sexo: (_v, n) => ["m", "f", "h", "masculino", "femenino", "hombre", "mujer"].includes(n),
  estadoCivil: (v) => !!matchOption(FIELD_BY_KEY.estadoCivil, v),
  tipoPersona: (v) => !!matchOption(FIELD_BY_KEY.tipoPersona, v),
  rfc: (v) => RE_RFC.test(upperId(v)),
  curp: (v) => RE_CURP.test(upperId(v)),
  email: (v) => RE_EMAIL.test(v.trim()),
  telefono: (v) => /^[\d\s()+\-.]+$/.test(v) && normalizePhone(v).length === 10,
  codigoPostal: (v) => /^\d{4,5}$/.test(v.trim()) && normalizeCP(v).length === 5,
  estado: (v) => !!canonicalEstado(v),
  numeroExterior: (_v, n) => /^(\d{1,5} ?[a-z]?|s n|sn)$/.test(n),
  numeroInterior: (_v, n) => /^([a-z]?\d{1,4}[a-z]?|[a-z])$/.test(n),
  marca: (v) => !!canonicalBrand(v) && norm(v).split(" ").length <= 2,
  modelo: (_v, n) => /[a-z]/.test(n) && n.split(" ").length <= 3 && !canonicalBrand(n),
  anio: (v) => /^(19[89]\d|20[0-4]\d)$/.test(v.trim()),
  version: (_v, n) => /[a-z]/.test(n),
  uso: (v) => !!matchOption(FIELD_BY_KEY.uso, v),
  paquete: (v) => !!matchOption(FIELD_BY_KEY.paquete, v),
  formaPago: (v) => !!matchOption(FIELD_BY_KEY.formaPago, v),
  numeroSerie: (v) => RE_VIN.test(upperId(v)),
  numeroMotor: (v) => /^[A-Z0-9\-]{5,17}$/i.test(v.trim()) && /\d/.test(v),
  placas: (v) => {
    const p = v.toUpperCase().replace(/\s/g, "");
    return RE_PLACAS.test(p) && /[A-Z]/.test(p) && /\d/.test(p) && p.replace(/-/g, "").length >= 5 && p.length <= 9;
  },
  _vehiculo: (v) => !!findBrand(v) && norm(v).split(" ").length >= 2,
  _direccion: (_v, n) => /[a-z]/.test(n) && /\d/.test(n) && n.split(" ").length >= 3,
};

// Formats so specific that the values alone are enough to recognise the column.
const DISTINCTIVE = new Set([
  "rfc", "curp", "email", "numeroSerie", "telefono", "codigoPostal", "fechaNacimiento", "anio", "marca", "estado",
  "sexo", "_vehiculo",
]);

function contentScore(values: string[], key: string): number | null {
  const t = TESTS[key];
  if (!t || values.length === 0) return null;
  let ok = 0;
  for (const v of values) if (t(v, norm(v))) ok++;
  return ok / values.length;
}

function scoreColumn(header: string, values: string[], key: string, hasHeader: boolean) {
  const h = hasHeader ? headerScore(header, key) : 0;
  const c = contentScore(values, key);
  let s: number;
  let reason: string;
  if (h > 0 && c === null) {
    s = h * 0.9;
    reason = "por el encabezado";
  } else if (h > 0 && c !== null) {
    s = 0.6 * h + 0.4 * c;
    if (c < 0.3 && values.length >= 3) s *= 0.5;
    reason = c >= 0.7 ? "por el encabezado y los datos" : "por el encabezado";
  } else if (c !== null) {
    s = c * (DISTINCTIVE.has(key) ? 0.75 : 0.3);
    reason = "por el tipo de datos";
  } else {
    s = 0;
    reason = "";
  }
  return { score: s, reason };
}

// ---------------------------------------------------------------- sheet layout
function nonEmpty(r: string[]) {
  return r.filter((c) => c !== "").length;
}

function findHeaderRow(rows: string[][]): { index: number; matches: number } {
  let best = { index: -1, matches: 0 };
  const limit = Math.min(rows.length, 30);
  for (let i = 0; i < limit; i++) {
    const r = rows[i];
    if (nonEmpty(r) < 2) continue;
    let m = 0;
    for (const c of r) if (c && !/^\d+([.,]\d+)?$/.test(c) && bestHeaderMatch(c) >= 0.7) m++;
    if (m > best.matches) best = { index: i, matches: m };
  }
  return best.matches >= 2 ? best : { index: -1, matches: 0 };
}

function transpose(rows: string[][]): string[][] {
  const w = Math.max(0, ...rows.map((r) => r.length));
  const out: string[][] = [];
  for (let c = 0; c < w; c++) out.push(rows.map((r) => r[c] ?? ""));
  return out;
}

function analyzeRows(name: string, rows: string[][], transposed: boolean): SheetAnalysis {
  const header = findHeaderRow(rows);
  const hasHeader = header.index >= 0;
  const headerCells = hasHeader ? rows[header.index] : [];
  const start = hasHeader ? header.index + 1 : 0;
  const headerKey = headerCells.map(norm).join("|");

  let dataRows: number[] = [];
  for (let i = start; i < rows.length; i++) {
    const r = rows[i];
    if (nonEmpty(r) < 2) continue; // titles, blank lines
    if (hasHeader && r.map(norm).join("|") === headerKey) continue; // repeated header
    if (r.some((c) => /^(total|totales|subtotal|gran total|suma)\b/.test(norm(c)))) continue; // summary rows
    dataRows.push(i);
  }
  // Rows much emptier than the typical row are notes or totals, not clients.
  if (dataRows.length >= 3) {
    const counts = dataRows.map((i) => nonEmpty(rows[i])).sort((a, b) => a - b);
    const median = counts[Math.floor(counts.length / 2)];
    dataRows = dataRows.filter((i) => nonEmpty(rows[i]) >= Math.max(2, Math.ceil(median * 0.4)));
  }

  const width = Math.max(0, ...rows.map((r) => r.length));
  const candidates: { col: number; key: string; score: number; reason: string }[] = [];
  const columns: ColumnGuess[] = [];
  for (let c = 0; c < width; c++) {
    const values = dataRows.map((i) => rows[i][c] ?? "").filter((v) => v !== "").slice(0, 60);
    const hdr = headerCells[c] ?? "";
    if (!values.length && !hdr) continue;
    columns.push({ index: c, header: hdr, samples: values.slice(0, 4), field: "", confidence: 0, reason: "" });
    for (const t of TARGETS) {
      const { score, reason } = scoreColumn(hdr, values, t.key, hasHeader);
      if (score >= 0.4) candidates.push({ col: c, key: t.key, score, reason });
    }
  }

  // Best pairs first, each field and each column used once.
  candidates.sort((a, b) => b.score - a.score);
  const usedKeys = new Set<string>();
  const usedCols = new Set<number>();
  for (const cand of candidates) {
    if (usedKeys.has(cand.key) || usedCols.has(cand.col)) continue;
    const col = columns.find((x) => x.index === cand.col)!;
    col.field = cand.key;
    col.confidence = Math.min(1, cand.score);
    col.reason = cand.reason;
    usedKeys.add(cand.key);
    usedCols.add(cand.col);
  }

  // Without headers, names and car models have no unique format. Use position:
  // the first column of 2+ plain words is the name, the word right after the brand is the model.
  if (!hasHeader) {
    const free = (c: ColumnGuess) => !c.field;
    const valuesOf = (c: ColumnGuess) => dataRows.map((i) => rows[i][c.index] ?? "").filter(Boolean);
    const take = (c: ColumnGuess, key: string, reason: string) => {
      c.field = key;
      c.confidence = 0.5;
      c.reason = reason;
      usedKeys.add(key);
      usedCols.add(c.index);
    };
    if (!usedKeys.has("_nombreCompleto") && !usedKeys.has("nombre")) {
      const col = columns.find((c) => free(c) && (contentScore(valuesOf(c), "_nombreCompleto") ?? 0) >= 0.8);
      if (col) take(col, "_nombreCompleto", "parece nombre completo");
    }
    const brand = columns.find((c) => c.field === "marca");
    if (brand && !usedKeys.has("modelo")) {
      const next = columns.find((c) => c.index === brand.index + 1);
      if (next && free(next) && (contentScore(valuesOf(next), "modelo") ?? 0) >= 0.8) take(next, "modelo", "está junto a la marca");
    }
  }

  // A "Nombre" column that really holds full names, with no surname columns.
  const nameCol = columns.find((c) => c.field === "nombre");
  if (nameCol && !usedKeys.has("apellidoPaterno") && !usedKeys.has("_apellidos") && !usedKeys.has("_nombreCompleto")) {
    const vals = dataRows.map((i) => norm(rows[i][nameCol.index])).filter(Boolean);
    const multi = vals.filter((v) => v.split(" ").length >= 2).length;
    if (vals.length && multi / vals.length >= 0.6) {
      nameCol.field = "_nombreCompleto";
      nameCol.reason = "trae nombre y apellidos juntos";
    }
  }

  const assigned = columns.filter((c) => c.field);
  const score = assigned.reduce((s, c) => s + c.confidence, 0) * Math.log2(dataRows.length + 1);
  return { name, rows, transposed, headerRow: header.index, dataRows, columns, score };
}

export function analyzeSheet(sheet: Sheet): SheetAnalysis {
  const normal = analyzeRows(sheet.name, sheet.rows, false);
  // A sheet laid out as a vertical form ("Nombre | Juan" per row) works better transposed.
  if (normal.headerRow < 0 || normal.columns.filter((c) => c.field).length < 3) {
    const t = analyzeRows(sheet.name, transpose(sheet.rows), true);
    if (t.score > normal.score * 1.2 && t.headerRow >= 0) return t;
  }
  return normal;
}

export function analyzeWorkbook(sheets: Sheet[]) {
  const analyses = sheets.map(analyzeSheet);
  let best = 0;
  analyses.forEach((a, i) => {
    if (a.score > analyses[best].score) best = i;
  });
  return { sheets: analyses, best };
}
