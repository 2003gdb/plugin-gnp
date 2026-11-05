import { getCurrentUser } from "@/lib/auth";
import { addVehicle, createClient, findMatchingClient, recordImport, tx, updateClient, type Data } from "@/lib/db";
import { buildRecord, groupRecords, type Mapping } from "@/lib/import/normalize";
import { norm } from "@/lib/mx";

type Body = {
  filename: string;
  sheetName: string;
  rows: string[][];
  dataRows: number[];
  mapping: Mapping;
  excludedRows?: number[];
};

function sameVehicle(a: Data, b: Data) {
  if (a.numeroSerie && b.numeroSerie) return a.numeroSerie === b.numeroSerie;
  return norm(`${a.marca} ${a.modelo} ${a.anio}`) === norm(`${b.marca} ${b.modelo} ${b.anio}`);
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Inicia sesión de nuevo." }, { status: 401 });

  const body = (await req.json()) as Body;
  if (!Array.isArray(body.rows) || !Array.isArray(body.dataRows) || typeof body.mapping !== "object") {
    return Response.json({ error: "Datos incompletos." }, { status: 400 });
  }
  const excluded = new Set(body.excludedRows ?? []);
  const records = body.dataRows
    .filter((i) => !excluded.has(i) && Array.isArray(body.rows[i]))
    .map((i) => buildRecord(body.rows[i].map(String), i + 1, body.mapping));
  const groups = groupRecords(records);

  const result = tx(() => {
    let created = 0, updated = 0, vehicles = 0;
    for (const g of groups) {
      const existing = findMatchingClient(user.id, g.cliente);
      let clientId: number;
      if (existing) {
        // The spreadsheet is the newest information: its values win, blanks keep what we had.
        updateClient(user.id, existing.id, { ...existing.data, ...g.cliente });
        clientId = existing.id;
        updated++;
      } else {
        clientId = createClient(user.id, g.cliente);
        created++;
      }
      const have = existing?.vehicles.map((v) => v.data) ?? [];
      for (const v of g.vehiculos) {
        if (have.some((h) => sameVehicle(h, v))) continue;
        addVehicle(user.id, clientId, v);
        have.push(v);
        vehicles++;
      }
    }
    recordImport(user.id, String(body.filename ?? "archivo"), String(body.sheetName ?? ""), created, updated, vehicles);
    return { created, updated, vehicles };
  });

  return Response.json(result);
}
