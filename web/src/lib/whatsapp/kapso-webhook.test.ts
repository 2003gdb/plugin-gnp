import { test } from "node:test";
import assert from "node:assert/strict";
import { parseKapsoDelivery, parseKapsoEvent } from "./kapso-webhook.ts";
import { createHmac } from "node:crypto";
import { verifyKapsoSignature } from "./kapso-signature.ts";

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
      kind: "text",
      contactName: "Juan Pérez",
      providerMessageId: "wamid.IN1",
    },
  });
});

function inbound(message: Record<string, unknown>) {
  const event = parseKapsoEvent("whatsapp.message.received", {
    ...received,
    message: { id: "wamid.X", from: "5215512345678", kapso: { direction: "inbound" }, ...message },
  });
  return event?.kind === "inbound" ? { text: event.msg.text, kind: event.msg.kind } : event;
}

test("photos, audio and other media become notes the bot never reads", () => {
  assert.deepEqual(inbound({ type: "image", image: { caption: "Mi tarjeta" } }), { text: "[Foto] Mi tarjeta", kind: "media" });
  assert.deepEqual(inbound({ type: "image", image: {} }), { text: "[Foto]", kind: "media" });
  assert.deepEqual(
    inbound({ type: "audio", audio: {}, kapso: { direction: "inbound", transcript: { text: "Es un Versa 2020" } } }),
    { text: "[Audio] Es un Versa 2020", kind: "media" },
  );
  assert.deepEqual(inbound({ type: "document", document: { filename: "poliza.pdf" } }), { text: "[Documento] poliza.pdf", kind: "media" });
  assert.deepEqual(inbound({ type: "sticker", sticker: {} }), { text: "[Sticker]", kind: "media" });
  assert.deepEqual(inbound({ type: "location", location: { name: "Casa" } }), { text: "[Ubicación] Casa", kind: "media" });
  assert.deepEqual(inbound({ type: "unsupported" }), { text: "[Mensaje no compatible]", kind: "media" });
});

test("button and list taps are text for the bot; reactions are dropped", () => {
  assert.deepEqual(inbound({ type: "interactive", interactive: { type: "button_reply", button_reply: { id: "1", title: "Sí" } } }), {
    text: "Sí",
    kind: "text",
  });
  assert.deepEqual(inbound({ type: "button", button: { text: "Cotizar", payload: "cotizar" } }), { text: "Cotizar", kind: "text" });
  assert.equal(inbound({ type: "reaction", reaction: { emoji: "👍" } }), null);
});

test("chats imported when the agent connected are never answered", () => {
  assert.equal(inbound({ type: "text", text: { body: "hola" }, kapso: { direction: "inbound", origin: "history_sync" } }), null);
});

test("failed delivery becomes a plain Spanish reason", () => {
  const body = {
    phone_number_id: "123456",
    message: {
      id: "wamid.OUT9",
      type: "text",
      kapso: {
        direction: "outbound",
        status: "failed",
        statuses: [{ status: "sent" }, { status: "failed", errors: [{ code: 131047, title: "Re-engagement message" }] }],
      },
    },
  };
  assert.deepEqual(parseKapsoEvent("whatsapp.message.failed", body), {
    kind: "failed",
    failure: {
      providerMessageId: "wamid.OUT9",
      error: "Pasaron más de 24 horas desde el último mensaje del cliente. WhatsApp no deja responder hasta que vuelva a escribir.",
    },
  });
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

test("buffered delivery yields every message in the batch", () => {
  const events = parseKapsoDelivery("whatsapp.message.received", { batch: true, data: [received, received] });
  assert.equal(events.length, 2);
  assert.equal(events[0].kind, "inbound");
  assert.deepEqual(parseKapsoDelivery("whatsapp.message.received", received).length, 1);
});

test("signature matches HMAC SHA256 hex of the raw body", () => {
  const raw = JSON.stringify(received);
  const good = createHmac("sha256", "s3cret").update(raw).digest("hex");
  assert.equal(verifyKapsoSignature(raw, good, "s3cret"), true);
  assert.equal(verifyKapsoSignature(raw + " ", good, "s3cret"), false);
  assert.equal(verifyKapsoSignature(raw, "short", "s3cret"), false);
  assert.equal(verifyKapsoSignature(raw, null, "s3cret"), false);
});
