// Kapso webhook: WhatsApp messages for every connected agent arrive here.
// Each number gets its own Kapso webhook pointing at this URL (created in completeKapsoConnection).
import { after } from "next/server";
import { handleAgentEcho, handleInbound, handleMessageFailed } from "@/lib/inbox/handle-inbound";
import { parseKapsoDelivery } from "@/lib/whatsapp/kapso-webhook";
import { verifyKapsoSignature } from "@/lib/whatsapp/kapso-signature";

export async function POST(request: Request) {
  const secret = process.env.KAPSO_WEBHOOK_SECRET;
  if (!secret) return Response.json({ error: "Kapso aún no está conectado" }, { status: 501 });

  // Verify against the raw bytes Kapso signed, before parsing.
  const raw = await request.text();
  if (!verifyKapsoSignature(raw, request.headers.get("x-webhook-signature"), secret)) {
    console.warn("kapso webhook: firma inválida");
    return Response.json({ error: "Firma inválida" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return Response.json({ error: "JSON inválido" }, { status: 400 });
  }

  // Repeated deliveries are dropped by messages.provider_message_id (unique), so no idempotency table is needed.
  const events = parseKapsoDelivery(request.headers.get("x-webhook-event"), body);
  // Answer 200 right away (Kapso retries after 10 s); the bot and the WhatsApp send run after the response.
  if (events.length > 0) {
    after(async () => {
      for (const event of events) {
        try {
          if (event.kind === "inbound") await handleInbound(event.msg);
          else if (event.kind === "echo") await handleAgentEcho(event.echo);
          else await handleMessageFailed(event.failure);
        } catch (error) {
          console.error("kapso webhook", error);
        }
      }
    });
  }
  return Response.json({ ok: true });
}
