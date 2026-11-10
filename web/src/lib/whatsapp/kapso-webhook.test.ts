import { test } from "node:test";
import assert from "node:assert/strict";
import { parseKapsoEvent } from "./kapso-webhook.ts";

const received = {
  phone_number_id: "123456",
  message: {
    id: "wamid.IN1",
    type: "text",
    from: "5215512345678",
    text: { body: "Hola, quiero cotizar" },
    kapso: { direction: "inbound", content: "Hola, quiero cotizar" },
  },
  conversation: { contact_name: "Juan Pérez", phone_number: "5215512345678" },
};

test("received text becomes an inbound message", () => {
  assert.deepEqual(parseKapsoEvent("whatsapp.message.received", received), {
    kind: "inbound",
    msg: {
      phoneNumberId: "123456",
      from: "5215512345678",
      text: "Hola, quiero cotizar",
      contactName: "Juan Pérez",
      providerMessageId: "wamid.IN1",
    },
  });
});

test("non text message uses kapso.content", () => {
  const body = {
    ...received,
    message: { id: "wamid.IN2", type: "image", from: "5215512345678", kapso: { content: "[Imagen] tarjeta.jpg" } },
  };
  const event = parseKapsoEvent("whatsapp.message.received", body);
  assert.equal(event?.kind === "inbound" && event.msg.text, "[Imagen] tarjeta.jpg");
});

test("message typed in the WhatsApp Business app becomes an agent echo", () => {
  const body = {
    phone_number_id: "123456",
    message: {
      id: "wamid.OUT1",
      type: "text",
      to: "5215512345678",
      text: { body: "Hola Juan, te marco en 5 minutos" },
      kapso: { direction: "outbound", origin: "business_app", content: "Hola Juan, te marco en 5 minutos" },
    },
    conversation: { phone_number: "5215512345678" },
  };
  assert.deepEqual(parseKapsoEvent("whatsapp.message.sent", body), {
    kind: "echo",
    echo: {
      phoneNumberId: "123456",
      to: "5215512345678",
      text: "Hola Juan, te marco en 5 minutos",
      providerMessageId: "wamid.OUT1",
    },
  });
});

test("message sent through the API is not an echo", () => {
  const body = {
    phone_number_id: "123456",
    message: { id: "wamid.OUT2", type: "text", to: "5215512345678", text: { body: "Hola" }, kapso: { direction: "outbound", origin: "cloud_api" } },
  };
  assert.equal(parseKapsoEvent("whatsapp.message.sent", body), null);
});

test("other events, missing header and batches are ignored", () => {
  assert.equal(parseKapsoEvent("whatsapp.message.delivered", received), null);
  assert.equal(parseKapsoEvent(null, received), null);
  assert.equal(parseKapsoEvent("whatsapp.message.received", { batch: true, data: [received] }), null);
  assert.equal(parseKapsoEvent("whatsapp.message.received", "not json"), null);
});
