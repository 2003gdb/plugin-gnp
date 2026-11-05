import { getCurrentUser } from "@/lib/auth";
import { readSpreadsheet, UnsupportedFileError } from "@/lib/import/parse";
import { analyzeWorkbook } from "@/lib/import/detect";
import { aiAvailable } from "@/lib/import/ai";

const MAX_BYTES = 15 * 1024 * 1024;
const MAX_ROWS = 10000;

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Inicia sesión de nuevo." }, { status: 401 });

  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return Response.json({ error: "No llegó ningún archivo." }, { status: 400 });
  if (file.size > MAX_BYTES) return Response.json({ error: "El archivo pesa más de 15 MB." }, { status: 400 });

  try {
    const buf = Buffer.from(await file.arrayBuffer());
    const sheets = (await readSpreadsheet(buf, file.name)).map((s) => ({ ...s, rows: s.rows.slice(0, MAX_ROWS) }));
    if (!sheets.length) return Response.json({ error: "El archivo no tiene datos." }, { status: 400 });
    const result = analyzeWorkbook(sheets);
    return Response.json({ filename: file.name, ...result, aiAvailable: aiAvailable() });
  } catch (e) {
    if (e instanceof UnsupportedFileError) return Response.json({ error: e.message }, { status: 400 });
    console.error("analyze failed", e);
    return Response.json({ error: "No pude leer el archivo. ¿Está dañado o protegido con contraseña?" }, { status: 400 });
  }
}
