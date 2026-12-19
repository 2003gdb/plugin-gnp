import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { beforeEach, expect, it, vi } from 'vitest';
import { requestGenderize } from './remote-http';

const transport = vi.hoisted(() => vi.fn());
vi.mock('server-only', () => ({}));
vi.mock('node:https', () => ({ get: transport }));

function reply(body: string, status = 200): void {
  transport.mockImplementation((_url: URL, _options: unknown, ready: (r: Readable) => void) => {
    const response = Readable.from([body]);
    Object.assign(response, { statusCode: status });
    ready(response);
    return new EventEmitter();
  });
}

const full = { name: 'ANA', country_id: 'MX', gender: 'female', probability: 0.95, count: 100 };
beforeEach(() => {
  transport.mockReset();
});

it('calls the fixed HTTPS host with just the normalized single name, MX and the server key', async () => {
  reply(JSON.stringify(full));
  await expect(requestGenderize('ANA', 'test')).resolves.toEqual({ ok: true, gender: 'femenino' });
  expect(transport).toHaveBeenCalledOnce();
  const call: readonly unknown[] = transport.mock.calls[0] ?? [];
  expect(call[0]).toEqual(new URL('https://api.genderize.io/?name=ANA&country_id=MX&apikey=test'));
  expect(call[1]).toHaveProperty('signal');
  expect(
    typeof call[1] === 'object' &&
      call[1] !== null &&
      'signal' in call[1] &&
      call[1].signal instanceof AbortSignal,
  ).toBe(true);
  expect(typeof call[2]).toBe('function');
});

it.each([{ count: 99 }, { probability: 0.94 }, { gender: null }])(
  'abstains for %o',
  async (change) => {
    reply(JSON.stringify({ ...full, ...change }));
    await expect(requestGenderize('ANA', 'test')).resolves.toEqual({ ok: true, gender: null });
  },
);

it.each([
  'wrong',
  'a'.repeat(4200),
  JSON.stringify({ ...full, country_id: 'US' }),
  JSON.stringify({ ...full, name: 'ANABEL' }),
])('rejects a malformed or mismatched response', async (body) => {
  reply(body);
  await expect(requestGenderize('ANA', 'test')).resolves.toEqual({
    ok: false,
    reason: 'invalid_response',
  });
});

it('treats rate limiting, redirects and socket timeouts as unavailable', async () => {
  reply('', 429);
  await expect(requestGenderize('ANA', 'test')).resolves.toEqual({
    ok: false,
    reason: 'rate_limited',
  });
  reply('', 307);
  await expect(requestGenderize('ANA', 'test')).resolves.toEqual({ ok: false, reason: 'http' });
  transport.mockImplementationOnce(() => {
    const request = new EventEmitter();
    queueMicrotask(() => request.emit('error', new Error('timeout')));
    return request;
  });
  await expect(requestGenderize('ANA', 'test')).resolves.toEqual({
    ok: false,
    reason: 'unavailable',
  });
});
