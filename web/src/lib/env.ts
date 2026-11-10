// Reads required env vars once, with a clear error when one is missing.

function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Falta la variable de entorno ${name}. Revisa web/.env.local`);
  return value;
}

// NEXT_PUBLIC_* must be referenced literally so Next.js can inline them in the browser bundle.
export const supabaseUrl = () =>
  required("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL);
export const supabasePublishableKey = () =>
  required("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);

// Server only.
export const supabaseSecretKey = () => required("SUPABASE_SECRET_KEY", process.env.SUPABASE_SECRET_KEY);
export const appUrl = () => process.env.APP_URL ?? "http://localhost:3000";

/** Without a Kapso key the app runs in test mode: WhatsApp connection is simulated. */
export const kapsoEnabled = () => Boolean(process.env.KAPSO_API_KEY);
