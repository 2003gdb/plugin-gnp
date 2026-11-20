// Server-side settings the portal asks about, on top of platform/config (the only reader of
// process.env, coding standards §4.2.11).
import 'server-only';
import { logger } from '@/platform/logger';
import { serverConfig } from '@/platform/config/server';

export const supabaseUrl = (): string => serverConfig().supabaseUrl;
export const supabasePublishableKey = (): string => serverConfig().supabasePublishableKey;
export const supabaseSecretKey = (): string => serverConfig().supabaseSecretKey;
export const appUrl = (): string => serverConfig().appUrl;
export const kapsoApiKey = (): string | undefined => serverConfig().kapsoApiKey;
export const kapsoWebhookSecret = (): string | undefined => serverConfig().kapsoWebhookSecret;
/** Unset = the Jotform bridge (/api/jotform/message) is off. */
export const jotformApiKey = (): string | undefined => serverConfig().jotformApiKey;

/** Without a Kapso key the app runs in test mode: WhatsApp connection is simulated. */
export const kapsoEnabled = (): boolean => kapsoApiKey() !== undefined;

/**
 * With Kapso on, Kapso must reach the portal from outside (public https APP_URL) and sign its webhooks.
 * Returns what is missing, in words for the agent, or null when connecting can work.
 */
export function kapsoConfigProblem(): string | null {
  if (!kapsoEnabled()) return null;
  if (!appUrl().startsWith('https://') || kapsoWebhookSecret() === undefined) {
    logger.error('kapso_config_incomplete', {
      reason: 'APP_URL must be public https and KAPSO_WEBHOOK_SECRET must be set',
    });
    return 'La conexión con WhatsApp no está configurada todavía. Avisa al administrador.';
  }
  return null;
}
