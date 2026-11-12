import Link from "next/link";
import { notFound } from "next/navigation";
import { ContactDataForm } from "@/components/crm/contact-data-form";
import { BotPauseToggle, StageSelect } from "@/components/crm/contact-controls";
import { formatPhone } from "@/components/crm/format";
import { MessageThread } from "@/components/crm/message-thread";
import { ReplyBox } from "@/components/crm/reply-box";
import { Card } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import type { ContactData } from "@/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MESSAGE_LIMIT = 200;

export default async function ClientePage({ params }: PageProps<"/clientes/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const supabase = await createClient();
  const [contactRes, messagesRes] = await Promise.all([
    supabase.from("contacts").select("id, name, wa_id, stage, data, bot_paused").eq("id", id).maybeSingle(),
    supabase
      .from("messages")
      .select("id, sender, body, created_at, status, error")
      .eq("contact_id", id)
      .order("created_at", { ascending: false })
      .limit(MESSAGE_LIMIT),
  ]);
  if (contactRes.error || messagesRes.error) {
    console.error("cliente detail", contactRes.error ?? messagesRes.error);
    throw new Error("No se pudo cargar este cliente.");
  }
  const contact = contactRes.data;
  if (!contact) notFound(); // RLS hides other agents' contacts, so they land here too.

  const messages = [...messagesRes.data].reverse(); // oldest first
  const data = (contact.data ?? {}) as ContactData;
  const phone = formatPhone(contact.wa_id);

  return (
    <div className="space-y-5">
      <Link href="/clientes" className="inline-block py-2 text-sm text-neutral-600 hover:text-neutral-900">
        &larr; Clientes
      </Link>

      <header className="space-y-1">
        <h1 className="text-2xl font-semibold break-words">{contact.name || phone}</h1>
        {contact.name ? <p className="text-neutral-600">{phone}</p> : null}
      </header>

      <Card className="space-y-5">
        <StageSelect contactId={contact.id} stage={contact.stage} />
        <BotPauseToggle contactId={contact.id} paused={contact.bot_paused} />
      </Card>

      <Card className="space-y-3">
        <h2 className="text-sm font-medium text-neutral-500">Conversación</h2>
        <MessageThread messages={messages} />
        <ReplyBox contactId={contact.id} />
      </Card>

      <Card className="space-y-3">
        <h2 className="text-sm font-medium text-neutral-500">Datos</h2>
        <ContactDataForm contactId={contact.id} name={contact.name} data={data} />
      </Card>
    </div>
  );
}
