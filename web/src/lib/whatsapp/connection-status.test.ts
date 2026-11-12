import { test } from "node:test";
import assert from "node:assert/strict";
import { connectionReasonText, parseKapsoProjectEvent, toE164 } from "./connection-status.ts";

test("disconnected event carries Meta's reason", () => {
  const body = {
    event: "whatsapp.phone_number.disconnected",
    phone_number_id: "123",
    disconnection: { reason: "primary_inactivity", initiated_by: "system" },
  };
  assert.deepEqual(parseKapsoProjectEvent("whatsapp.phone_number.disconnected", body), {
    phoneNumberIds: ["123"],
    status: "disconnected",
    reason: "primary_inactivity",
  });
  assert.equal(connectionReasonText("primary_inactivity"), "No abriste WhatsApp Business en tu celular en unos 14 días.");
});

test("disconnected without a reason still disconnects", () => {
  const change = parseKapsoProjectEvent(null, { event: "whatsapp.phone_number.disconnected", phone_number_id: "123", disconnection: { reason: null } });
  assert.deepEqual(change, { phoneNumberIds: ["123"], status: "disconnected", reason: "disconnected" });
  assert.equal(connectionReasonText("disconnected"), null);
});

test("reconnected and account events", () => {
  assert.deepEqual(parseKapsoProjectEvent("whatsapp.phone_number.reconnected", { phone_number_id: "123" }), {
    phoneNumberIds: ["123"],
    status: "connected",
    reason: null,
  });
  const account = { phone_numbers: [{ id: "1", display_phone_number: "+52" }, { id: "2" }] };
  assert.deepEqual(parseKapsoProjectEvent("whatsapp.account.disabled", account), {
    phoneNumberIds: ["1", "2"],
    status: "disconnected",
    reason: "account_disabled",
  });
  assert.deepEqual(parseKapsoProjectEvent("whatsapp.account.restricted", account)?.status, null);
});

test("unknown events or missing numbers are ignored", () => {
  assert.equal(parseKapsoProjectEvent("whatsapp.phone_number.created", { phone_number_id: "1" }), null);
  assert.equal(parseKapsoProjectEvent("whatsapp.phone_number.disconnected", {}), null);
  assert.equal(parseKapsoProjectEvent("whatsapp.account.disabled", { phone_numbers: [] }), null);
  assert.equal(parseKapsoProjectEvent(null, "x"), null);
});

test("reconnect number in E.164", () => {
  assert.equal(toE164("+52 55 1234 5678"), "+525512345678");
  assert.equal(toE164("Modo prueba"), null);
  assert.equal(toE164(null), null);
});
