import { redirect } from "next/navigation";
import { getCurrentAgent } from "@/lib/auth";
import { LinkButton, Narrow } from "@/components/ui";

export default async function Home() {
  if (await getCurrentAgent()) redirect("/clientes");

  return (
    <Narrow>
      <div className="space-y-3">
        <h1 className="text-3xl font-semibold">Asistente de seguros</h1>
        <p className="text-lg text-neutral-600">
          Tu asistente de WhatsApp atiende a tus clientes y te deja todo listo para cotizar.
        </p>
      </div>
      <div className="space-y-3">
        <LinkButton href="/registro">Empezar</LinkButton>
        <LinkButton href="/entrar" variant="secondary">
          Ya tengo cuenta
        </LinkButton>
      </div>
    </Narrow>
  );
}
