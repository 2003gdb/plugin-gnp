import type { BotEngine } from "@/types";
import { ConnectionTestBot } from "./connection-test";

// Single swap point for the bot. To use another bot, implement BotEngine and change this line.
// The message pipeline (src/lib/inbox) only talks to `bot`.
// Today: the connection test bot, until the real engine is connected.
export const bot: BotEngine = new ConnectionTestBot();
