import Link from "next/link";
import { Card } from "@/components/ui";

// What trips agents up on Facebook's connection screens (Kapso + Meta support notes). Kept short on purpose.
const ITEMS = [
  "Ten a la mano tu celular con WhatsApp Business actualizado.",
  "Hazlo desde una computadora: vas a escanear un código QR con el celular.",
  "Si Facebook te pide un código por SMS, no lo escribas.",
  "No elijas “usar un nombre visible con un número virtual”.",
  "Deja marcados todos los permisos que pide Facebook.",
  "“Compartir chats”: tú decides. Si compartes, se copian tus chats de los últimos 6 meses. No se puede cambiar después.",
];

export function ConnectChecklist() {
  return (
    <Card className="space-y-3">
      <h2 className="text-sm font-medium text-neutral-500">Antes de conectar</h2>
      <ul className="space-y-2">
        {ITEMS.map((item) => (
          <li key={item} className="flex gap-3 text-base">
            <span aria-hidden className="font-semibold">&#10003;</span>
            <span>{item}</span>
          </li>
        ))}
      </ul>
      <Link href="/whatsapp/ayuda" className="inline-block text-sm text-neutral-600 underline hover:text-neutral-900">
        ¿Facebook no aceptó tu número?
      </Link>
    </Card>
  );
}
