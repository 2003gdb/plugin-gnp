import { LinkButton, Narrow } from "@/components/ui";
import { getCurrentAgent } from "@/lib/auth";
import { retryHref } from "@/lib/whatsapp/retry-href";

// Meta shows these messages inside Facebook's window; they never reach the portal, so the agent matches them here.
// Source: Kapso's embedded signup error playbook and coexistence troubleshooting docs.
const CASES: { says: string; todo: string }[] = [
  {
    says: "Tu número no es apto, o necesita más actividad en WhatsApp Business (código 3441045).",
    todo: "Facebook no dice por qué. Sigue usando WhatsApp Business normalmente e intenta otro día, o usa otro número.",
  },
  {
    says: "El número está conectado a otro proveedor (código 2655093).",
    todo: "Pide a tu proveedor anterior que lo desconecte y libere su línea de crédito. Luego intenta de nuevo.",
  },
  {
    says: "El número ya pertenece a otra empresa de Facebook (código 2494064).",
    todo: "La persona que administra esa empresa tiene que liberarlo. Nosotros no podemos moverlo.",
  },
  {
    says: "Etiquetas automáticas o un agente de IA activo (códigos 3441061 o 3441060).",
    todo: "En WhatsApp Business, apaga las etiquetas automáticas y desconecta cualquier agente de IA. Intenta de nuevo.",
  },
  {
    says: "Un punto rojo en el paso del número, o “1 de 2 agregados” (código 2388386).",
    todo: "Tu cuenta de Facebook llegó al límite de números. Borra los números pendientes en WhatsApp Manager, espera 5 minutos e intenta de nuevo.",
  },
  {
    says: "No tienes permiso, o el número no está en la empresa elegida (códigos 3441038 o 3441062).",
    todo: "Entra con la cuenta de Facebook dueña del negocio y elige la empresa correcta.",
  },
  {
    says: "Te pide un código por SMS o llamada.",
    todo: "No lo escribas: eso quita el número de WhatsApp Business. Cierra la ventana y escríbenos.",
  },
  {
    says: "La ventana de Facebook no se abre, o el botón “Siguiente” no responde.",
    todo: "Usa Chrome, desactiva bloqueadores de anuncios e intenta en unos minutos.",
  },
];

export default async function WhatsappAyudaPage() {
  const agent = await getCurrentAgent();
  return (
    <Narrow fill={false}>
      <h1 className="text-2xl font-semibold">¿Facebook no aceptó tu número?</h1>
      <p className="text-neutral-600">Busca el mensaje que viste.</p>
      <ul className="space-y-4">
        {CASES.map((c) => (
          <li key={c.says} className="space-y-1 border-b border-neutral-200 pb-4">
            <p className="font-medium">{c.says}</p>
            <p className="text-neutral-600">{c.todo}</p>
          </li>
        ))}
      </ul>
      <LinkButton href={retryHref(agent)}>Intentar de nuevo</LinkButton>
    </Narrow>
  );
}
