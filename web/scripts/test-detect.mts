// Runs the import detection on every file in ../samples and prints the result.
import fs from "node:fs";
import path from "node:path";
import { readSpreadsheet } from "../src/lib/import/parse";
import { analyzeWorkbook } from "../src/lib/import/detect";
import { buildRecord, groupRecords } from "../src/lib/import/normalize";

const dir = path.resolve(process.cwd(), "../samples");
for (const f of fs.readdirSync(dir).sort()) {
  const sheets = await readSpreadsheet(fs.readFileSync(path.join(dir, f)), f);
  const { sheets: an, best } = analyzeWorkbook(sheets);
  const a = an[best];
  console.log(`\n=== ${f} -> sheet "${a.name}" header row ${a.headerRow} transposed=${a.transposed} rows=${a.dataRows.length}`);
  for (const c of a.columns) console.log(`  [${c.index}] ${JSON.stringify(c.header).padEnd(24)} -> ${(c.field || "-").padEnd(16)} ${c.confidence.toFixed(2)} ${c.reason}`);
  const mapping = Object.fromEntries(a.columns.map((c) => [c.index, c.field]));
  const recs = a.dataRows.map((i) => buildRecord(a.rows[i], i + 1, mapping));
  const groups = groupRecords(recs);
  for (const g of groups) console.log("  ->", JSON.stringify(g.cliente), "| vehiculos:", JSON.stringify(g.vehiculos), g.issues.length ? "| issues: " + g.issues.join("; ") : "");
  const skipped = recs.filter((r) => r.skip).length;
  if (skipped) console.log(`  (${skipped} filas omitidas)`);
}
