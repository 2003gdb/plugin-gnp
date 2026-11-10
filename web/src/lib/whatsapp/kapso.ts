import type { Channel } from "@/types";
import { sendTextMessage } from "./kapso-api";

/** Sends messages to the customer's WhatsApp through Kapso. */
export const kapsoChannel: Channel = {
  async sendText({ phoneNumberId, to, text }) {
    if (!phoneNumberId) throw new Error("Tu WhatsApp no está conectado");
    const providerMessageId = await sendTextMessage(phoneNumberId, to, text);
    return { providerMessageId };
  },
};
