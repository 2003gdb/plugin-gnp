import { test } from "node:test";
import assert from "node:assert/strict";
import { describeSendError, parseErrorBody, SEND_ERRORS } from "./send-errors.ts";

test("reads both Kapso error shapes", () => {
  assert.deepEqual(parseErrorBody('{"error":"Cannot send non-template messages outside the 24-hour window.","next_steps":"x"}'), {
    code: undefined,
    detail: "Cannot send non-template messages outside the 24-hour window.",
  });
  assert.deepEqual(parseErrorBody('{"error":"Saldo","code":"service_credits_exhausted"}'), {
    code: "service_credits_exhausted",
    detail: "Saldo",
  });
  assert.deepEqual(parseErrorBody('{"error":{"message":"Re-engagement","type":"MessageError","code":131047}}'), {
    code: 131047,
    detail: "Re-engagement",
  });
  assert.deepEqual(parseErrorBody("<html>bad gateway</html>"), { detail: "<html>bad gateway</html>" });
});

test("maps failures to plain Spanish", () => {
  assert.equal(describeSendError({ status: 422, code: 131047 }), SEND_ERRORS.window);
  assert.equal(describeSendError({ status: 422, detail: "Cannot send non-template messages outside the 24-hour window." }), SEND_ERRORS.window);
  assert.equal(describeSendError({ status: 402, code: "service_credits_exhausted" }), SEND_ERRORS.credits);
  assert.equal(describeSendError({ status: 429 }), SEND_ERRORS.rate);
  assert.equal(describeSendError({ code: "131056" }), SEND_ERRORS.rate);
  assert.equal(describeSendError({ code: 131026 }), SEND_ERRORS.recipient);
  assert.equal(describeSendError({ status: 0, code: "timeout" }), SEND_ERRORS.timeout);
  assert.equal(describeSendError(new Error(SEND_ERRORS.notConnected)), SEND_ERRORS.notConnected);
  assert.equal(describeSendError({ status: 500 }), SEND_ERRORS.other);
  assert.equal(describeSendError("boom"), SEND_ERRORS.other);
});
