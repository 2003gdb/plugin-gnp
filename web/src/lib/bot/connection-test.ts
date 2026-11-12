// Connection test bot: answers every customer message with one fixed reply that says it is a test.
// Used to check the WhatsApp connection end to end before the real bot exists. Changes no contact data.
// Only `import type` here so node --test can run this file without the Next.js path aliases.
import type { BotEngine, BotInput, BotOutput } from "@/types";

export class ConnectionTestBot implements BotEngine {
  async reply(input: BotInput): Promise<BotOutput> {
    const agentName = input.agent.name.trim();
    const who = agentName ? `el asistente de prueba de ${agentName}` : "un asistente de prueba";
    return { replies: [`Hola, soy ${who}. Recibí tu mensaje. Esto es solo una prueba de conexión.`] };
  }
}
