import { redirect } from "next/navigation";
import { requireAgent } from "@/lib/auth";
import { kapsoEnabled } from "@/lib/env";
import { connectWhatsapp, finishOnboarding } from "@/app/actions/whatsapp";
import { Card, Narrow } from "@/components/ui";
import { StepIndicator } from "@/components/onboarding/step-indicator";
import { SubmitButton } from "@/components/onboarding/submit-button";
import { TestChat } from "@/components/test-chat";

export default async function BienvenidaPage() {
  const agent = await requireAgent();
  if (agent.onboarding_step >= 3) redirect("/clientes");

  return agent.onboarding_step === 1 ? <ConnectStep /> : <TryStep />;
}

function ConnectStep() {
  return (
    <Narrow fill={false}>
      <StepIndicator step={1} total={2} />
      <h1 className="text-2xl font-semibold">Conecta tu WhatsApp</h1>
      <Card>
        <p className="flex gap-3 text-base">
          <span aria-hidden className="font-semibold">&#10003;</span>
          Usa WhatsApp Business con un número solo para clientes
        </p>
      </Card>
      {kapsoEnabled() ? null : (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Modo prueba: la conexión es simulada.
        </p>
      )}
      <form action={connectWhatsapp}>
        <SubmitButton pendingLabel="Conectando...">Conectar WhatsApp</SubmitButton>
      </form>
    </Narrow>
  );
}

function TryStep() {
  return (
    <Narrow fill={false}>
      <StepIndicator step={2} total={2} />
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold">Pruébalo</h1>
        <p className="text-neutral-600">Escribe como si fueras tu cliente.</p>
      </div>
      <TestChat />
      <form action={finishOnboarding}>
        <SubmitButton pendingLabel="Un momento...">Listo, ir a mis clientes</SubmitButton>
      </form>
    </Narrow>
  );
}
