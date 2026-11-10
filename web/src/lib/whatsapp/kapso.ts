import type { Channel } from "@/types";

/** Sends messages to the customer's WhatsApp through Kapso. Not connected yet. */
export const kapsoChannel: Channel = {
  async sendText() {
    // TODO: send through Kapso's Meta proxy (WhatsApp Cloud API compatible) with KAPSO_API_KEY.
    // Endpoint and auth header to be confirmed in Kapso docs. Return the WhatsApp message id as providerMessageId.
    throw new Error("Kapso aún no está conectado");
  },
};
