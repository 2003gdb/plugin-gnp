import type { JSX } from 'react';
import { LinkButton, Narrow } from '@/components/ui';
import { getCurrentAgent } from '@/lib/auth';
import { retryHref } from '@/lib/whatsapp/retry-href';

// Meta shows these messages inside Facebook's window; they never reach the portal, so the agent matches them here.
// Sources: Kapso's embedded signup error playbook and "Bring your own SIM troubleshooting", and Meta's
// "Website field optional" page (read 2026-11-17).
const CASES: { says: string; todo: string }[] = [
  {
    says: 'Te pide verificar tu empresa antes de enviar mensajes.',
    todo: 'Falta el sitio web de tu negocio. En Facebook, entra a Configuración del negocio, luego a Información del negocio, y pega el enlace del sitio web o de la página de tu negocio en redes sociales.',
  },
  {
    // A line bought new can carry the account of whoever had the number before (first seen 2026-11-17).
    says: 'Dice que tu número está en la app WhatsApp Business, y tú nunca la usaste (código 3441072).',
    todo: 'El número tuvo otro dueño que sí la usó. Instala WhatsApp Business, registra ese número con el código por SMS y luego borra la cuenta en Ajustes, Cuenta, Eliminar cuenta. Espera unos minutos e intenta de nuevo. También puedes usar otro número.',
  },
  {
    says: 'El número ya está registrado en WhatsApp.',
    todo: 'Borra la cuenta de WhatsApp de ese número desde el celular e intenta de nuevo.',
  },
  {
    says: 'El número está conectado a otro proveedor (código 2655093).',
    todo: 'Pide a tu proveedor anterior que lo desconecte y libere su línea de crédito. Luego intenta de nuevo.',
  },
  {
    says: 'El número ya pertenece a otra empresa de Facebook (código 2494064).',
    todo: 'La persona que administra esa empresa tiene que liberarlo. Nosotros no podemos moverlo.',
  },
  {
    says: 'Un punto rojo en el paso del número, o “1 de 2 agregados” (código 2388386).',
    todo: 'Tu cuenta de Facebook llegó al límite de números. Borra los números pendientes en WhatsApp Manager, espera 5 minutos e intenta de nuevo.',
  },
  {
    says: 'No tienes permiso, o el número no está en la empresa elegida (códigos 3441038 o 3441062).',
    todo: 'Entra con la cuenta de Facebook dueña del negocio y elige la empresa correcta.',
  },
  {
    says: 'No llega el código por SMS.',
    todo: 'Espera a que termine el contador y pide otro, o elige recibirlo por llamada. Si falla varias veces, deja de intentar y escríbenos: demasiados intentos bloquean el número por un tiempo.',
  },
  {
    says: 'La ventana de Facebook no se abre, o el botón “Siguiente” no responde.',
    todo: 'Usa Chrome, desactiva bloqueadores de anuncios e intenta en unos minutos.',
  },
];

export default async function WhatsappAyudaPage(): Promise<JSX.Element> {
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
