import { userFromRequest } from "@/lib/auth";
import { getClient } from "@/lib/db";
import { extClient, extFields } from "@/lib/ext";

export async function GET(req: Request, ctx: RouteContext<"/api/ext/clientes/[id]">) {
  const user = userFromRequest(req);
  if (!user) return Response.json({ error: "Token inválido o revocado." }, { status: 401 });
  const { id } = await ctx.params;
  const c = getClient(user.id, Number(id));
  if (!c) return Response.json({ error: "Cliente no encontrado." }, { status: 404 });
  return Response.json({ ...extClient(c), fields: extFields() });
}
