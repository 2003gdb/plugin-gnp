import Link from "next/link";
import { connectWhatsapp } from "@/app/actions/whatsapp";
import { AgentNameForm, BotEnabledToggle, PendingButton } from "@/components/crm/settings-forms";
import { Card, ErrorText } from "@/components/ui";
import { requireAgent } from "@/lib/auth";
import { kapsoConfigProblem } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { refreshConnectionHealth } from "@/lib/whatsapp/connection-health";
import { connectionReasonText } from "@/lib/whatsapp/connection-status";
import { syncKapsoConnection } from "@/lib/whatsapp/kapso-onboarding";
import type { WhatsappConnection } from "@/types";

type ConnectionView = Pick<WhatsappConnection, "provider" | "status" | "display_phone" | "status_reason"> | null;

function connectionText(connection: ConnectionView): { title: string; detail?: string } {
  if (connection?.provider === "test") return { title: "Modo prueba", detail: "Los mensajes no salen a WhatsApp." };
  if (connection?.status === "connected") {
    return { title: "Conectado", detail: connectionReasonText(connection.status_reason) ?? connection.display_phone ?? undefined };
  }
  return {
    title: "Desconectado",
    detail: connectionReasonText(connection?.status_reason) ?? "Tus clientes no reciben respuestas.",
  };
}

export default async function AjustesPage() {
  const agent = await requireAgent();
  // Bring the stored status up to date before showing it: a connection Kapso finished without us,
  // or a number that dropped (or came back) while a webhook was missed.
  await syncKapsoConnection(agent);
  await refreshConnectionHealth(agent.id);

  const supabase = await createClient();
  const { data: connection, error } = await supabase
    .from("whatsapp_connections")
    .select("provider, status, display_phone, status_reason")
    .eq("agent_id", agent.id)
    .maybeSingle();
  if (error) {
    console.error("ajustes connection", error);
    throw new Error("No se pudo cargar tu conexión de WhatsApp.");
  }
  const status = connectionText(connection);
  const problem = kapsoConfigProblem();

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-semibold">Ajustes</h1>

      <Card className="space-y-3">
        <h2 className="text-sm font-medium text-neutral-500">WhatsApp</h2>
        <p className="text-base font-medium">{status.title}</p>
        {status.detail ? <p className="text-sm text-neutral-600">{status.detail}</p> : null}
        {problem ? (
          <ErrorText>{problem}</ErrorText>
        ) : (
          <form action={connectWhatsapp}>
            <PendingButton pendingText="Abriendo...">Reconectar</PendingButton>
          </form>
        )}
        <Link href="/whatsapp/ayuda" className="inline-block text-sm text-neutral-600 underline hover:text-neutral-900">
          ¿Facebook no aceptó tu número?
        </Link>
      </Card>

      <Card className="space-y-3">
        <h2 className="text-sm font-medium text-neutral-500">Asistente</h2>
        <BotEnabledToggle enabled={agent.bot_enabled} />
      </Card>

      <Card className="space-y-3">
        <h2 className="text-sm font-medium text-neutral-500">Tu perfil</h2>
        <AgentNameForm name={agent.name} />
      </Card>
    </div>
  );
}
