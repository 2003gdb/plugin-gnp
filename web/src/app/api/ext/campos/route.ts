import { userFromRequest } from "@/lib/auth";
import { extFields } from "@/lib/ext";

export async function GET(req: Request) {
  if (!userFromRequest(req)) return Response.json({ error: "Token inválido o revocado." }, { status: 401 });
  return Response.json({ fields: extFields() });
}
