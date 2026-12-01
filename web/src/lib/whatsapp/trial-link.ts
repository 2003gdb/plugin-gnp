import { toE164 } from './connection-status';

export interface TrialConnection {
  readonly provider: string;
  readonly status: string;
  readonly display_phone: string | null;
}

/** Only an explicitly connected real channel supplies its own dialable number, never a Meta id. */
export function whatsappTrialHref(
  connection: TrialConnection | null | undefined,
): string | undefined {
  if (connection?.provider !== 'kapso' || connection.status !== 'connected') return undefined;
  const display = connection.display_phone?.trim();
  if (display === undefined || !/^\+?[\d\s().-]+$/u.test(display)) return undefined;
  const phone = toE164(display);
  return phone !== null && /^\+[1-9]\d{7,14}$/u.test(phone)
    ? `https://wa.me/${phone.slice(1)}`
    : undefined;
}
