import { test } from "node:test";
import assert from "node:assert/strict";
import type { BotInput } from "@/types";
import { ConnectionTestBot } from "./connection-test.ts";

const bot = new ConnectionTestBot();

function input(text: string, agentName = "Laura Gómez"): BotInput {
  return {
    agent: { id: "a1", name: agentName },
    contact: { id: "c1", name: "", stage: "nuevo", data: {} },
    history: [{ sender: "customer", body: text }],
    text,
  };
}

test("answers every message with one test reply and changes nothing", async () => {
  for (const text of ["Hola", "tengo un jetta 2019", "06700"]) {
    const out = await bot.reply(input(text));
    assert.deepEqual(out, {
      replies: ["Hola, soy el asistente de prueba de Laura Gómez. Recibí tu mensaje. Esto es solo una prueba de conexión."],
    });
  }
});

test("works without an agent name", async () => {
  const out = await bot.reply(input("Hola", "  "));
  assert.deepEqual(out.replies, ["Hola, soy un asistente de prueba. Recibí tu mensaje. Esto es solo una prueba de conexión."]);
});
