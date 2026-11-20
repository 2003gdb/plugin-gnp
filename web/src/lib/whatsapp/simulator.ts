import type { Channel } from '@/types';

/** In-portal test chat: replies are already stored in the database, nothing else to send. */
export const simulatorChannel: Channel = {
  sendText() {
    return Promise.resolve({});
  },
};
