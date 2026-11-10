// Kapso webhook: WhatsApp messages for every connected agent arrive here. Not wired yet.
import { after } from "next/server";
import { handleAgentEcho, handleInbound } from "@/lib/inbox/handle-inbound";
import { parseKapsoEvent } from "@/lib/whatsapp/kapso-webhook";

export async function POST(request: Request) {
  const secret = process.env.KAPSO_WEBHOOK_SECRET;
  if (!secret) return Response.json({ error: "Kapso aún no está conectado" }, { status: 501 });

  const raw = await request.text();
  // TODO: verify the delivery signature with `secret` over `raw` before trusting it (header and method to confirm in Kapso docs).
  //       Answer 401 when it does not match.
  // TODO: drop repeated deliveries by the X-Idempotency-Key header (messages.provider_message_id already blocks duplicate rows).

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return Response.json({ error: "JSON inválido" }, { status: 400 });
  }

  const event = parseKapsoEvent(request.headers.get("x-webhook-event"), body);
  // Answer 200 right away; the bot and the WhatsApp send run after the response.
  if (event) {
    after(async () => {
      try {
        if (event.kind === "inbound") await handleInbound(event.msg);
        else await handleAgentEcho(event.echo);
      } catch (error) {
        console.error("kapso webhook", error);
      }
    });
  }
  return Response.json({ ok: true });
}
