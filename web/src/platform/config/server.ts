// Server configuration (coding standards §4.2.11). The whole environment is validated on first use,
// so a missing variable fails at once with its name instead of in the middle of a conversation.
import 'server-only';
import { z } from 'zod';
import { publicConfig, type PublicConfig } from './public.ts';

/**
 * An unset variable and an empty one mean the same: not configured. Spaces and line breaks around a
 * value are dropped: a secret pasted from `openssl rand | pbcopy` carries a line break at the end.
 */
const optional = z
  .string()
  .optional()
  .transform((value) => {
    const trimmed = value?.trim();
    return trimmed === undefined || trimmed === '' ? undefined : trimmed;
  });

/** Comma separated auth user ids allowed to open /admin (read-only "ver como"). Empty = nobody. */
const idList = optional.pipe(
  z
    .string()
    .optional()
    .transform((v) => (v === undefined ? [] : v.split(',').map((id) => id.trim())))
    .pipe(z.array(z.uuid())),
);

const serverSchema = z.object({
  supabaseSecretKey: z.string().min(1),
  appUrl: z.url(),
  kapsoApiKey: optional,
  kapsoWebhookSecret: optional,
  jotformApiKey: optional,
  genderizeApiKey: optional,
  adminUserIds: idList,
});

export type ServerConfig = PublicConfig & z.infer<typeof serverSchema>;

export type ServerEnv = Readonly<{
  SUPABASE_SECRET_KEY: string | undefined;
  APP_URL: string | undefined;
  KAPSO_API_KEY: string | undefined;
  KAPSO_WEBHOOK_SECRET: string | undefined;
  JOTFORM_API_KEY: string | undefined;
  GENDERIZE_API_KEY?: string | undefined;
  ADMIN_USER_IDS?: string | undefined;
}>;

let cached: ServerConfig | undefined;

export function serverConfig(): ServerConfig {
  cached ??= {
    ...publicConfig(),
    ...parseServer({
      SUPABASE_SECRET_KEY: process.env['SUPABASE_SECRET_KEY'],
      APP_URL: process.env['APP_URL'],
      KAPSO_API_KEY: process.env['KAPSO_API_KEY'],
      KAPSO_WEBHOOK_SECRET: process.env['KAPSO_WEBHOOK_SECRET'],
      JOTFORM_API_KEY: process.env['JOTFORM_API_KEY'],
      GENDERIZE_API_KEY: process.env['GENDERIZE_API_KEY'],
      ADMIN_USER_IDS: process.env['ADMIN_USER_IDS'],
    }),
  };
  return cached;
}

/** Exported for tests: the same validation without reading the environment. */
export function parseServer(env: ServerEnv): z.infer<typeof serverSchema> {
  const result = serverSchema.safeParse({
    supabaseSecretKey: env.SUPABASE_SECRET_KEY,
    appUrl: env.APP_URL ?? 'http://localhost:3000',
    kapsoApiKey: env.KAPSO_API_KEY,
    kapsoWebhookSecret: env.KAPSO_WEBHOOK_SECRET,
    jotformApiKey: env.JOTFORM_API_KEY,
    genderizeApiKey: env.GENDERIZE_API_KEY,
    adminUserIds: env.ADMIN_USER_IDS,
  });
  if (!result.success) {
    const fields = result.error.issues.map((issue) => issue.path.join('.')).join(', ');
    throw new Error(
      `Configuración del servidor inválida o incompleta (${fields}). Revisa .env.local.`,
    );
  }
  return result.data;
}
