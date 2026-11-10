import { redirect } from "next/navigation";
import { LinkButton, Narrow } from "@/components/ui";
import { requireAgent } from "@/lib/auth";
import { completeKapsoConnection } from "@/lib/whatsapp/kapso-onboarding";

// Kapso sends the agent here after a successful setup link (?phone_number_id=...&display_phone_number=...).
// The number is confirmed with the Kapso API before anything is saved, so forged params do nothing.
export default async function WhatsappListoPage({ searchParams }: PageProps<"/whatsapp/listo">) {
  const agent = await requireAgent();
  const params = await searchParams;
  const phoneNumberId = typeof params.phone_number_id === "string" ? params.phone_number_id : "";

  let failed = !phoneNumberId;
  if (phoneNumberId) {
    try {
      await completeKapsoConnection(agent, phoneNumberId);
    } catch (error) {
      console.error("whatsapp/listo", error);
      failed = true;
    }
  }

  if (!failed) redirect(agent.onboarding_step >= 3 ? "/ajustes" : "/bienvenida");

  return (
    <Narrow>
      <h1 className="text-2xl font-semibold">No pudimos terminar la conexión</h1>
      <p className="text-neutral-600">Intenta de nuevo. Si sigue fallando, escríbenos.</p>
      <LinkButton href="/bienvenida">Intentar de nuevo</LinkButton>
    </Narrow>
  );
}
