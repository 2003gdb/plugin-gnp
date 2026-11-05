import { userFromRequest } from "@/lib/auth";
import { listClients } from "@/lib/db";
import { extClientSummary } from "@/lib/ext";

export async function GET(req: Request) {
  const user = userFromRequest(req);
  if (!user) return Response.json({ error: "Token inválido o revocado." }, { status: 401 });
  const q = new URL(req.url).searchParams.get("q") ?? "";
  return Response.json({ clientes: listClients(user.id, q, 50).map(extClientSummary) });
}
