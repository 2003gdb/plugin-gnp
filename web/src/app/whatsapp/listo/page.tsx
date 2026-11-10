import { LinkButton, Narrow, Spinner } from "@/components/ui";

// Kapso sends the agent here after a successful setup link, with query params
// setup_link_id, status, phone_number_id and display_phone_number.
// Query params can be forged, so this page never writes them to the database.
// TODO: verify the setup link with the Kapso API (by setup_link_id, for this agent's kapso_customer_id)
// before saving phone_number_id / display_phone and marking the connection as connected.
export default function WhatsappListoPage() {
  return (
    <Narrow>
      <Spinner label="Conectando tu WhatsApp..." />
      <LinkButton href="/bienvenida" variant="secondary">
        Volver
      </LinkButton>
    </Narrow>
  );
}
