import type { Channel } from '@/types';
import { sendTextMessage } from './kapso-api';
import { SEND_ERRORS } from './send-errors';

/** Sends messages to the customer's WhatsApp through Kapso. */
export const kapsoChannel: Channel = {
  async sendText({ phoneNumberId, to, text }) {
    if (phoneNumberId === '') throw new Error(SEND_ERRORS.notConnected);
    const providerMessageId = await sendTextMessage(phoneNumberId, to, text);
    return providerMessageId === undefined ? {} : { providerMessageId };
  },
};
