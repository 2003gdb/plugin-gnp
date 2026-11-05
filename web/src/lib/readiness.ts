import { FIELDS } from "./fields";
import type { Data } from "./db";

export function missing(cliente: Data, vehiculo: Data | undefined, kind: "quote" | "policy") {
  const out: string[] = [];
  for (const f of FIELDS) {
    const needed = kind === "quote" ? f.requiredForQuote : f.requiredForQuote || f.requiredForPolicy;
    if (!needed) continue;
    const src = f.entity === "cliente" ? cliente : vehiculo ?? {};
    if (!src[f.key]) out.push(f.label);
  }
  return out;
}
