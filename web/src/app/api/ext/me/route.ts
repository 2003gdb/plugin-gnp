import { userFromRequest } from "@/lib/auth";
import { countClients } from "@/lib/db";

export async function GET(req: Request) {
  const user = userFromRequest(req);
  if (!user) return Response.json({ error: "Token inválido o revocado." }, { status: 401 });
  return Response.json({ user: { name: user.name, email: user.email }, clientes: countClients(user.id) });
}
