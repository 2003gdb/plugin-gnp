// Kapso project webhook: number health for every agent (disconnected, reconnected, account blocked...).
// Created once by ensureProjectWebhook when an agent starts connecting. Message events go to /api/kapso/webhook.
import { applyConnectionChange } from "@/lib/whatsapp/connection-health";
import { parseKapsoProjectEvent } from "@/lib/whatsapp/connection-status";
import { verifyKapsoSignature } from "@/lib/whatsapp/kapso-signature";

export async function POST(request: Request) {
  const secret = process.env.KAPSO_WEBHOOK_SECRET;
  if (!secret) return Response.json({ error: "Kapso aún no está conectado" }, { status: 501 });

  const raw = await request.text();
  if (!verifyKapsoSignature(raw, request.headers.get("x-webhook-signature"), secret)) {
    console.warn("kapso project webhook: firma inválida");
    return Response.json({ error: "Firma inválida" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return Response.json({ error: "JSON inválido" }, { status: 400 });
  }

  const change = parseKapsoProjectEvent(request.headers.get("x-webhook-event"), body);
  if (!change) return Response.json({ ok: true });
  try {
    await applyConnectionChange(change);
  } catch (error) {
    // 500 makes Kapso retry; the Ajustes health check is the backstop if every retry fails.
    console.error("kapso project webhook", error);
    return Response.json({ error: "No se pudo guardar" }, { status: 500 });
  }
  return Response.json({ ok: true });
}
