import { ErrorText, LinkButton, Narrow } from "@/components/ui";

// Kapso sends the agent here when a setup link fails, with an error_code query param.
const MESSAGES: Record<string, string> = {
  facebook_auth_failed: "Cancelaste el inicio de sesión de Facebook.",
  phone_verification_failed: "No pudimos verificar tu número. Revisa el código e intenta de nuevo.",
  waba_limit_reached: "Tu cuenta de Facebook ya tiene el máximo de números de WhatsApp Business.",
  token_exchange_failed: "Facebook no respondió bien. Intenta de nuevo.",
  link_expired: "El enlace ya caducó. Intenta de nuevo.",
  already_used: "Este enlace ya se usó. Intenta de nuevo.",
};
const DEFAULT_MESSAGE = "No pudimos conectar tu WhatsApp. Intenta de nuevo.";

export default async function WhatsappErrorPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { error_code: code } = await searchParams;
  const message = (typeof code === "string" && MESSAGES[code]) || DEFAULT_MESSAGE;

  return (
    <Narrow>
      <h1 className="text-2xl font-semibold">No se conectó tu WhatsApp</h1>
      <ErrorText>{message}</ErrorText>
      <LinkButton href="/bienvenida">Intentar de nuevo</LinkButton>
    </Narrow>
  );
}
