import { describe, expect, it } from 'vitest';
import { describeSendError, parseErrorBody, SEND_ERRORS } from './send-errors.ts';

describe('parseErrorBody', () => {
  it('reads both Kapso error shapes', () => {
    expect(
      parseErrorBody(
        '{"error":"Cannot send non-template messages outside the 24-hour window.","next_steps":"x"}',
      ),
    ).toStrictEqual({
      code: undefined,
      detail: 'Cannot send non-template messages outside the 24-hour window.',
    });
    expect(parseErrorBody('{"error":"Saldo","code":"service_credits_exhausted"}')).toStrictEqual({
      code: 'service_credits_exhausted',
      detail: 'Saldo',
    });
    expect(
      parseErrorBody('{"error":{"message":"Re-engagement","type":"MessageError","code":131047}}'),
    ).toStrictEqual({
      code: 131047,
      detail: 'Re-engagement',
    });
    expect(parseErrorBody('<html>bad gateway</html>')).toStrictEqual({
      detail: '<html>bad gateway</html>',
    });
  });
});

describe('describeSendError', () => {
  it('maps failures to plain Spanish', () => {
    expect(describeSendError({ status: 422, code: 131047 })).toBe(SEND_ERRORS.window);
    expect(
      describeSendError({
        status: 422,
        detail: 'Cannot send non-template messages outside the 24-hour window.',
      }),
    ).toBe(SEND_ERRORS.window);
    expect(describeSendError({ status: 402, code: 'service_credits_exhausted' })).toBe(
      SEND_ERRORS.credits,
    );
    expect(describeSendError({ status: 429 })).toBe(SEND_ERRORS.rate);
    expect(describeSendError({ code: '131056' })).toBe(SEND_ERRORS.rate);
    expect(describeSendError({ code: 131026 })).toBe(SEND_ERRORS.recipient);
    expect(describeSendError({ status: 0, code: 'timeout' })).toBe(SEND_ERRORS.timeout);
    expect(describeSendError(new Error(SEND_ERRORS.notConnected))).toBe(SEND_ERRORS.notConnected);
    expect(describeSendError({ status: 500 })).toBe(SEND_ERRORS.other);
    expect(describeSendError('boom')).toBe(SEND_ERRORS.other);
  });
});
