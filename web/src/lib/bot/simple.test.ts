import { test } from "node:test";
import assert from "node:assert/strict";
import type { BotInput, BotOutput, ContactData } from "@/types";
import { SimpleBot } from "./simple.ts";

const bot = new SimpleBot();
const agent = { id: "a1", name: "Laura Gómez" };

/** Sends one message with the given saved data, like the pipeline does. */
function send(text: string, data: ContactData = {}, agentName = agent.name): Promise<BotOutput> {
  const input: BotInput = {
    agent: { ...agent, name: agentName },
    contact: { id: "c1", name: "", stage: "nuevo", data },
    history: [{ sender: "customer", body: text }],
    text,
  };
  return bot.reply(input);
}

/** Runs a whole conversation, merging data between turns. */
async function chat(texts: string[]) {
  let data: ContactData = {};
  const outputs: BotOutput[] = [];
  for (const text of texts) {
    const out = await send(text, data);
    data = { ...data, ...out.data };
    outputs.push(out);
  }
  return { data, outputs };
}

test("happy path collects name, car and postal code", async () => {
  const { data, outputs } = await chat(["Hola", "  juan pérez ", "Nissan Versa 2021", "06700"]);

  assert.deepEqual(outputs[0].replies, [
    "Hola, soy el asistente de Laura Gómez. Te ayudo a cotizar el seguro de tu auto. ¿Cómo te llamas?",
  ]);
  assert.deepEqual(outputs[1].replies, [
    "Gracias, Juan Pérez. ¿Qué auto tienes? Marca, modelo y año. Por ejemplo: Nissan Versa 2021",
  ]);
  assert.equal(outputs[1].name, "Juan Pérez");
  assert.equal(outputs[2].stage, "en_proceso");
  assert.equal(outputs[3].stage, "listo");
  assert.deepEqual(outputs[3].replies, ["Listo, Juan Pérez. Laura Gómez te contacta pronto con tu cotización."]);
  assert.deepEqual(data, {
    _paso: "listo",
    nombre: "Juan Pérez",
    marca: "Nissan",
    modelo: "Versa",
    anio: "2021",
    codigo_postal: "06700",
  });
});

test("greeting without agent name", async () => {
  const out = await send("Hola", {}, "");
  assert.deepEqual(out.replies, [
    "Hola, soy tu asistente de seguros. Te ayudo a cotizar el seguro de tu auto. ¿Cómo te llamas?",
  ]);
});

test("missing year asks for the year only and keeps brand and model", async () => {
  const { data, outputs } = await chat(["Hola", "Ana", "Mazda 3", "2019"]);
  assert.deepEqual(outputs[2].replies, ["¿De qué año es tu auto? Escribe solo el año. Por ejemplo: 2021"]);
  assert.equal(outputs[2].stage, "en_proceso");
  assert.equal(data._paso, "cp");
  assert.equal(data.marca, "Mazda");
  assert.equal(data.modelo, "3");
  assert.equal(data.anio, "2019");
});

test("year out of range is not accepted", async () => {
  const out = await send("Ford Mustang 1965", { _paso: "auto", nombre: "Ana" });
  assert.equal(out.data?._paso, "anio");
});

test("bad postal code asks again and stays on the same step", async () => {
  const saved = { _paso: "cp", nombre: "Ana" };
  const bad = await send("0670", saved);
  assert.deepEqual(bad.replies, ["Tu código postal debe tener 5 números. Por ejemplo: 06700"]);
  assert.equal(bad.data, undefined);
  assert.equal(bad.stage, undefined);

  const good = await send("Es el 44100", saved);
  assert.equal(good.data?.codigo_postal, "44100");
});

test("after done gives one short reply and changes nothing", async () => {
  const out = await send("¿Ya?", { _paso: "listo", nombre: "Ana" });
  assert.deepEqual(out.replies, ["Ya tengo tus datos. Laura Gómez te contacta pronto."]);
  assert.equal(out.data, undefined);
  assert.equal(out.stage, undefined);
});

test("no em dash in any reply", async () => {
  const { outputs } = await chat(["Hola", "Ana", "Mazda 3", "2019", "123", "06700", "gracias"]);
  for (const out of outputs) for (const r of out.replies) assert.ok(!r.includes("\u2014"), r);
});
