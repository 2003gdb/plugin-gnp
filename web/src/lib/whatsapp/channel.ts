import type { Channel } from "@/types";
import { kapsoChannel } from "./kapso";
import { simulatorChannel } from "./simulator";

/** Outgoing channel for a whatsapp_connections.provider value. Anything but "kapso" goes to the simulator. */
export function getChannel(provider: string): Channel {
  return provider === "kapso" ? kapsoChannel : simulatorChannel;
}
