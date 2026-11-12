import { redirect } from "next/navigation";
import { requireAgent } from "@/lib/auth";
import { kapsoConfigProblem, kapsoEnabled } from "@/lib/env";
import { connectWhatsapp, finishOnboarding } from "@/app/actions/whatsapp";
import { ErrorText, Narrow } from "@/components/ui";
import { ConnectChecklist } from "@/components/onboarding/connect-checklist";
import { StepIndicator } from "@/components/onboarding/step-indicator";
import { SubmitButton } from "@/components/onboarding/submit-button";
import { TestChat } from "@/components/test-chat";
import { syncKapsoConnection } from "@/lib/whatsapp/kapso-onboarding";

export default async function BienvenidaPage() {
  const agent = await requireAgent();
  if (agent.onboarding_step >= 3) redirect("/clientes");

  if (agent.onboarding_step === 1) {
    // The agent may have finished Kapso's page without coming back here (closed tab, session expired).
    if (await syncKapsoConnection(agent)) redirect("/bienvenida");
    return <ConnectStep />;
  }
  return <TryStep />;
}

function ConnectStep() {
  const problem = kapsoConfigProblem();
  return (
    <Narrow fill={false}>
      <StepIndicator step={1} total={2} />
      <h1 className="text-2xl font-semibold">Conecta tu WhatsApp</h1>
      <p className="text-base">Usa WhatsApp Business con un número solo para clientes.</p>
      {kapsoEnabled() ? <ConnectChecklist /> : (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Modo prueba: la conexión es simulada.
        </p>
      )}
      {problem ? (
        <ErrorText>{problem}</ErrorText>
      ) : (
        <form action={connectWhatsapp}>
          <SubmitButton pendingLabel="Conectando...">Conectar WhatsApp</SubmitButton>
        </form>
      )}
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
