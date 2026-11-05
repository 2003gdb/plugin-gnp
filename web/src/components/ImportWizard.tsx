"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { TARGETS, type SheetAnalysis } from "@/lib/import/detect";
import { buildRecord, groupRecords, type Mapping } from "@/lib/import/normalize";
import { formatDMY, fullName } from "@/lib/mx";

type Analysis = { filename: string; sheets: SheetAnalysis[]; best: number; aiAvailable: boolean };
type Result = { created: number; updated: number; vehicles: number };

const GROUPS = [...new Set(TARGETS.map((t) => t.group))];

function colLetter(i: number) {
  let s = "";
  i++;
  while (i > 0) {
    const m = (i - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    i = Math.floor((i - 1) / 26);
  }
  return s;
}

function Confidence({ value, field }: { value: number; field: string }) {
  if (!field) return <span className="text-xs text-slate-400">Se ignora</span>;
  if (value >= 0.75) return <span className="rounded-full bg-green-50 px-2 py-0.5 text-xs text-green-700">Seguro</span>;
  if (value >= 0.5) return <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-700">Revisa</span>;
  return <span className="rounded-full bg-orange-50 px-2 py-0.5 text-xs text-orange-700">Dudoso</span>;
}

export function ImportWizard() {
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [sheetIdx, setSheetIdx] = useState(0);
  const [mapping, setMapping] = useState<Mapping>({});
  const [conf, setConf] = useState<Record<number, number>>({});
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<"" | "upload" | "ai" | "commit">("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [showAll, setShowAll] = useState(false);

  const sheet = analysis?.sheets[sheetIdx];

  function selectSheet(a: Analysis, i: number) {
    setSheetIdx(i);
    const s = a.sheets[i];
    setMapping(Object.fromEntries(s.columns.map((c) => [c.index, c.field])));
    setConf(Object.fromEntries(s.columns.map((c) => [c.index, c.confidence])));
    setExcluded(new Set());
  }

  async function upload(file: File) {
    setBusy("upload");
    setError("");
    setResult(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/import/analyze", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "No pude leer el archivo.");
      setAnalysis(json);
      selectSheet(json, json.best);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy("");
    }
  }

  const groups = useMemo(() => {
    if (!sheet) return [];
    const recs = sheet.dataRows.map((i) => buildRecord(sheet.rows[i], i + 1, mapping));
    return groupRecords(recs);
  }, [sheet, mapping]);

  const skipped = useMemo(() => {
    if (!sheet) return 0;
    return sheet.dataRows.filter((i) => buildRecord(sheet.rows[i], i + 1, mapping).skip).length;
  }, [sheet, mapping]);

  const included = groups.filter((g) => !excluded.has(g.key));
  const vehicleCount = included.reduce((n, g) => n + g.vehiculos.length, 0);

  function setField(col: number, field: string) {
    setMapping((m) => {
      const next = { ...m };
      // a field can only come from one column
      if (field) for (const k of Object.keys(next)) if (next[Number(k)] === field) next[Number(k)] = "";
      next[col] = field;
      return next;
    });
    setConf((c) => ({ ...c, [col]: 1 }));
  }

  async function askAi() {
    if (!sheet) return;
    setBusy("ai");
    setError("");
    try {
      const res = await fetch("/api/import/ai", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ columns: sheet.columns.map((c) => ({ index: c.index, header: c.header, samples: c.samples })) }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "La IA no respondió.");
      const next: Mapping = {};
      const nextConf: Record<number, number> = {};
      const used = new Set<string>();
      for (const s of json.columns as { index: number; field: string; confidence: string }[]) {
        if (s.field && used.has(s.field)) continue;
        if (s.field) used.add(s.field);
        next[s.index] = s.field;
        nextConf[s.index] = s.confidence === "alta" ? 0.9 : s.confidence === "media" ? 0.6 : 0.4;
      }
      setMapping((m) => ({ ...m, ...next }));
      setConf((c) => ({ ...c, ...nextConf }));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy("");
    }
  }

  async function commit() {
    if (!sheet || !analysis) return;
    setBusy("commit");
    setError("");
    try {
      const excludedRows = groups.filter((g) => excluded.has(g.key)).flatMap((g) => g.rows.map((r) => r - 1));
      const res = await fetch("/api/import/commit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          filename: analysis.filename, sheetName: sheet.name, rows: sheet.rows, dataRows: sheet.dataRows, mapping, excludedRows,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "No se pudo importar.");
      setResult(json);
      setAnalysis(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy("");
    }
  }

  // ------------------------------------------------------------ result
  if (result) {
    return (
      <div className="card space-y-4">
        <h2 className="text-lg font-semibold">Listo</h2>
        <p className="text-slate-700">
          {result.created} clientes nuevos, {result.updated} actualizados y {result.vehicles} vehículos agregados.
        </p>
        <div className="flex gap-3">
          <Link className="btn-primary" href="/clientes">Ver clientes</Link>
          <button className="btn-secondary" onClick={() => setResult(null)}>Importar otro archivo</button>
        </div>
      </div>
    );
  }

  // ------------------------------------------------------------ upload
  if (!analysis || !sheet) {
    return (
      <div className="space-y-3">
        <label
          className="card flex cursor-pointer flex-col items-center justify-center gap-2 border-2 border-dashed py-14 text-center hover:border-blue-400"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files[0];
            if (f) upload(f);
          }}
        >
          <span className="text-lg font-medium">{busy === "upload" ? "Leyendo el archivo..." : "Arrastra tu Excel aquí o haz clic para elegirlo"}</span>
          <span className="text-sm text-slate-500">Archivos .xlsx o .csv. No importa cómo estén acomodadas las columnas.</span>
          <input
            type="file"
            className="hidden"
            accept=".xlsx,.xlsm,.csv,.txt,.xls"
            disabled={!!busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) upload(f);
              e.target.value = "";
            }}
          />
        </label>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      </div>
    );
  }

  // ------------------------------------------------------------ review
  const visible = showAll ? groups : groups.slice(0, 25);
  return (
    <div className="space-y-6">
      <div className="card space-y-2">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="mr-auto text-lg font-semibold">{analysis.filename}</h2>
          <button className="btn-secondary" onClick={() => setAnalysis(null)}>Elegir otro archivo</button>
        </div>
        {analysis.sheets.length > 1 && (
          <div className="flex flex-wrap gap-2 text-sm">
            <span className="text-slate-500">Hoja</span>
            {analysis.sheets.map((s, i) => (
              <button
                key={s.name + i}
                className={i === sheetIdx ? "btn-primary px-3 py-1" : "btn-secondary px-3 py-1"}
                onClick={() => selectSheet(analysis, i)}
              >
                {s.name}
              </button>
            ))}
          </div>
        )}
        <p className="text-sm text-slate-600">
          {sheet.headerRow >= 0
            ? `Encontré los encabezados en la fila ${sheet.headerRow + 1}${sheet.transposed ? " (la hoja estaba en vertical, la giré)" : ""} y ${sheet.dataRows.length} filas con datos.`
            : `La hoja no tiene encabezados. Adiviné cada columna por sus datos. ${sheet.dataRows.length} filas con datos.`}
        </p>
      </div>

      <section className="card space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <h3 className="mr-auto font-semibold">1. Revisa qué es cada columna</h3>
          {analysis.aiAvailable && (
            <button className="btn-secondary" onClick={askAi} disabled={!!busy} title="Envía los encabezados y 3 ejemplos por columna a Claude">
              {busy === "ai" ? "Revisando..." : "Revisar con IA"}
            </button>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="py-2 pr-3">Columna</th>
                <th className="py-2 pr-3">Ejemplos</th>
                <th className="py-2 pr-3">Es</th>
                <th className="py-2"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sheet.columns.map((c) => (
                <tr key={c.index}>
                  <td className="py-2 pr-3 align-top">
                    <div className="font-medium">{c.header || `Columna ${colLetter(c.index)}`}</div>
                    {c.header && <div className="text-xs text-slate-400">{sheet.transposed ? `Fila ${c.index + 1}` : `Columna ${colLetter(c.index)}`}</div>}
                  </td>
                  <td className="max-w-xs py-2 pr-3 align-top text-xs text-slate-600">
                    {c.samples.slice(0, 3).map((s, i) => (
                      <div key={i} className="truncate">{s}</div>
                    ))}
                  </td>
                  <td className="py-2 pr-3 align-top">
                    <select
                      className="input min-w-52"
                      value={mapping[c.index] ?? ""}
                      onChange={(e) => setField(c.index, e.target.value)}
                      aria-label={`Campo para ${c.header || colLetter(c.index)}`}
                    >
                      <option value="">No importar</option>
                      {GROUPS.map((g) => (
                        <optgroup key={g} label={g}>
                          {TARGETS.filter((t) => t.group === g).map((t) => (
                            <option key={t.key} value={t.key}>{t.label}</option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </td>
                  <td className="py-2 align-top"><Confidence value={conf[c.index] ?? 0} field={mapping[c.index] ?? ""} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card space-y-3">
        <h3 className="font-semibold">2. Confirma los clientes</h3>
        <p className="text-sm text-slate-600">
          Así quedarían. Desmarca los que no quieras importar. Si un cliente ya existe (mismo RFC, CURP, correo o nombre) se actualiza en lugar de duplicarse.
          {skipped > 0 && ` ${skipped} filas sin nombre se van a omitir.`}
        </p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="py-2 pr-2"></th>
                <th className="py-2 pr-3">Cliente</th>
                <th className="py-2 pr-3">Datos</th>
                <th className="py-2 pr-3">Vehículos</th>
                <th className="py-2">Avisos</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visible.map((g) => {
                const off = excluded.has(g.key);
                return (
                  <tr key={g.key} className={off ? "opacity-40" : ""}>
                    <td className="py-2 pr-2 align-top">
                      <input
                        type="checkbox"
                        checked={!off}
                        aria-label="Importar"
                        onChange={() =>
                          setExcluded((s) => {
                            const n = new Set(s);
                            if (n.has(g.key)) n.delete(g.key);
                            else n.add(g.key);
                            return n;
                          })
                        }
                      />
                    </td>
                    <td className="py-2 pr-3 align-top">
                      <div className="font-medium">{fullName(g.cliente) || g.cliente.email}</div>
                      <div className="text-xs text-slate-400">Fila {g.rows.join(", ")}</div>
                    </td>
                    <td className="py-2 pr-3 align-top text-xs text-slate-600">
                      {[g.cliente.rfc, g.cliente.fechaNacimiento && formatDMY(g.cliente.fechaNacimiento), g.cliente.sexo, g.cliente.telefono, g.cliente.email, g.cliente.codigoPostal && `CP ${g.cliente.codigoPostal}`]
                        .filter(Boolean)
                        .join(" · ")}
                    </td>
                    <td className="py-2 pr-3 align-top text-xs">
                      {g.vehiculos.map((v, i) => (
                        <div key={i}>{[v.marca, v.modelo, v.version, v.anio].filter(Boolean).join(" ")}</div>
                      ))}
                    </td>
                    <td className="py-2 align-top text-xs text-amber-700">
                      {g.issues.map((x, i) => (
                        <div key={i}>{x}</div>
                      ))}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {groups.length > 25 && !showAll && (
          <button className="text-sm text-blue-700 hover:underline" onClick={() => setShowAll(true)}>
            Ver los {groups.length} clientes
          </button>
        )}
      </section>

      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn-primary" onClick={commit} disabled={!!busy || included.length === 0}>
          {busy === "commit" ? "Importando..." : `Importar ${included.length} clientes y ${vehicleCount} vehículos`}
        </button>
        <button className="btn-secondary" onClick={() => setAnalysis(null)}>Cancelar</button>
      </div>
    </div>
  );
}
