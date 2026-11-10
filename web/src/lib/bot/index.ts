import type { BotEngine } from "@/types";
import { SimpleBot } from "./simple";

// Single swap point for the bot. To use another bot, implement BotEngine and change this line.
// The message pipeline (src/lib/inbox) only talks to `bot`.
export const bot: BotEngine = new SimpleBot();
