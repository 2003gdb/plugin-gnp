import { groupFields, type FieldDef } from "@/lib/fields";
import type { Data } from "@/lib/db";

/** Renders form inputs for a list of fields, grouped by section. */
export function FieldInputs({ fields, values = {}, prefix = "" }: { fields: FieldDef[]; values?: Data; prefix?: string }) {
  return (
    <div className="space-y-6">
      {groupFields(fields).map((g) => (
        <fieldset key={g.name}>
          <legend className="mb-3 text-sm font-semibold text-slate-800">{g.name}</legend>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {g.fields.map((f) => {
              const id = `${prefix}${f.key}`;
              const v = values[f.key] ?? "";
              return (
                <div key={f.key}>
                  <label className="label" htmlFor={id}>
                    {f.label}
                    {f.requiredForQuote && <span className="ml-1 text-blue-700" title="Necesario para cotizar">*</span>}
                  </label>
                  {f.options ? (
                    <select className="input" id={id} name={id} defaultValue={f.options.includes(v) || !v ? v : v}>
                      <option value="">Sin dato</option>
                      {v && !f.options.includes(v) && <option value={v}>{v}</option>}
                      {f.options.map((o) => (
                        <option key={o} value={o}>{o}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      className="input"
                      id={id}
                      name={id}
                      defaultValue={v}
                      type={f.type === "date" ? "date" : f.type === "email" ? "email" : "text"}
                      inputMode={f.type === "phone" || f.type === "number" ? "numeric" : undefined}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </fieldset>
      ))}
    </div>
  );
}

export function readFields(form: FormData, fields: FieldDef[], prefix = ""): Data {
  const d: Data = {};
  for (const f of fields) {
    const v = String(form.get(`${prefix}${f.key}`) ?? "").trim();
    if (v) d[f.key] = v;
  }
  return d;
}
