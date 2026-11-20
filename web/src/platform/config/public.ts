// Browser-safe configuration (coding standards §4.2.11: process.env is read only in platform/config).
// Next.js inlines NEXT_PUBLIC_* into the browser bundle only when each one is written out literally,
// so every variable is named here, never looked up through a variable.
import { z } from 'zod';

const publicSchema = z.object({
  supabaseUrl: z.url(),
  supabasePublishableKey: z.string().min(1),
});

export type PublicConfig = z.infer<typeof publicSchema>;

let cached: PublicConfig | undefined;

/** Validated once; throws with the names of the missing variables. */
export function publicConfig(): PublicConfig {
  cached ??= parsePublic({
    supabaseUrl: process.env['NEXT_PUBLIC_SUPABASE_URL'],
    supabasePublishableKey: process.env['NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'],
  });
  return cached;
}

/** Exported for tests: the same validation without reading the environment. */
export function parsePublic(
  raw: Readonly<Record<keyof PublicConfig, string | undefined>>,
): PublicConfig {
  const result = publicSchema.safeParse(raw);
  if (!result.success) {
    const fields = result.error.issues.map((issue) => issue.path.join('.')).join(', ');
    throw new Error(
      `Configuración pública inválida o incompleta (${fields}). Revisa NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.`,
    );
  }
  return result.data;
}
