// The one logger of the portal (coding standards §4.2.12 and §10). JSON lines with an event name and
// context. Personal data never reaches a log line: keys that can hold it are replaced, and emails and
// long digit runs (phones, cards) are masked inside any string that remains.

type Level = 'info' | 'warn' | 'error';
export type LogContext = Readonly<Record<string, unknown>>;

const REDACTED = '[redacted]';
// Matched as substrings of the lowercased key: `contactName`, `wa_id`, `body`, `apiKey`…
const SENSITIVE_KEYS = [
  'body',
  'text',
  'message_text',
  'name',
  'phone',
  'wa_id',
  'email',
  'address',
  'postal',
  'token',
  'secret',
  'password',
  'key',
  'authorization',
  'cookie',
] as const;
const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/g;
const LONG_DIGITS = /\+?\d[\d\s-]{6,}\d/g;

function isSensitiveKey(key: string): boolean {
  const lower = key.toLowerCase();
  return SENSITIVE_KEYS.some((part) => lower.includes(part));
}

function maskString(value: string): string {
  return value.replace(EMAIL, REDACTED).replace(LONG_DIGITS, REDACTED);
}

function redactRecord(record: object, depth: number): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(record).map(([key, item]: [string, unknown]) => [
      key,
      isSensitiveKey(key) ? REDACTED : redact(item, depth + 1),
    ]),
  );
}

/** Exported for tests. Depth-limited so a cycle cannot hang a log call. */
export function redact(value: unknown, depth = 0): unknown {
  if (depth > 5) return REDACTED;
  if (typeof value === 'string') return maskString(value);
  if (value instanceof Error) return { name: value.name, message: maskString(value.message) };
  if (Array.isArray(value)) return value.map((item: unknown) => redact(item, depth + 1));
  if (typeof value === 'object' && value !== null) return redactRecord(value, depth);
  return value;
}

function write(level: Level, event: string, context: LogContext): void {
  const line = JSON.stringify({
    level,
    event,
    at: new Date().toISOString(),
    ...redactRecord(context, 0),
  });
  // eslint-disable-next-line no-console -- the logger is the one place that writes to the console (§4.2.12)
  console[level](line);
}

export const logger = {
  info: (event: string, context: LogContext = {}): void => {
    write('info', event, context);
  },
  warn: (event: string, context: LogContext = {}): void => {
    write('warn', event, context);
  },
  error: (event: string, context: LogContext = {}): void => {
    write('error', event, context);
  },
} as const;
