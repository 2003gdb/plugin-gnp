import Anthropic from "@anthropic-ai/sdk";
import { getCurrentUser } from "@/lib/auth";
import { aiAvailable, aiSuggestMapping, type AiColumn } from "@/lib/import/ai";

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Inicia sesión de nuevo." }, { status: 401 });
  if (!aiAvailable()) return Response.json({ error: "La revisión con IA no está configurada." }, { status: 400 });

  const body = (await req.json()) as { columns?: AiColumn[] };
  const columns = (body.columns ?? []).slice(0, 80).map((c) => ({
    index: Number(c.index),
    header: String(c.header ?? "").slice(0, 120),
    samples: (c.samples ?? []).slice(0, 3).map((s) => String(s).slice(0, 120)),
  }));
  try {
    return Response.json({ columns: await aiSuggestMapping(columns) });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return Response.json({ error: "La IA está saturada, intenta en un minuto." }, { status: 429 });
    if (e instanceof Anthropic.AuthenticationError) return Response.json({ error: "La clave de la IA no es válida." }, { status: 500 });
    if (e instanceof Anthropic.APIError) return Response.json({ error: `Error de la IA (${e.status}).` }, { status: 502 });
    console.error("ai mapping failed", e);
    return Response.json({ error: e instanceof Error ? e.message : "Error de la IA." }, { status: 500 });
  }
}
