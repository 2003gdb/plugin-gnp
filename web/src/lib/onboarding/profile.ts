// What the agent tells us for their public page. The same rules check each screen of the
// onboarding in the browser and the whole profile again in the server action.
import { z } from 'zod';

export const DESCRIPTION_MIN = 20;
export const DESCRIPTION_MAX = 280;
const EMAIL_MAX = 254;
const CITY_MIN = 2;
const CITY_MAX = 80;

export const profileSchema = z.object({
  description: z
    .string()
    .trim()
    .min(DESCRIPTION_MIN, `Escribe al menos ${String(DESCRIPTION_MIN)} letras.`)
    .max(DESCRIPTION_MAX, `Máximo ${String(DESCRIPTION_MAX)} letras.`),
  publicEmail: z
    .string()
    .trim()
    .toLowerCase()
    .max(EMAIL_MAX, 'Ese correo es muy largo.')
    .pipe(z.email('Revisa que tu correo esté bien escrito.')),
  city: z
    .string()
    .trim()
    .min(CITY_MIN, 'Escribe tu ciudad.')
    .max(CITY_MAX, 'Ese nombre es muy largo.'),
});

export type Profile = z.infer<typeof profileSchema>;
export type ProfileField = keyof Profile;

/** The problem with one field, in words for the agent, or undefined when it is fine. */
export function profileFieldError(field: ProfileField, value: string): string | undefined {
  const result = profileSchema.shape[field].safeParse(value);
  return result.success ? undefined : result.error.issues[0]?.message;
}
