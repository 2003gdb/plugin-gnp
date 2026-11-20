import { describe, expect, it } from 'vitest';
import { DESCRIPTION_MAX, profileFieldError, profileSchema } from './profile.ts';

const VALID = {
  description: 'Te explico tu seguro sin letra chiquita.',
  publicEmail: 'agente@example.com',
  city: 'Guadalajara, Jalisco',
};

describe('profileSchema', () => {
  it('accepts a full profile and cleans it', () => {
    const parsed = profileSchema.parse({
      description: `  ${VALID.description}  `,
      publicEmail: '  Agente@Example.com ',
      city: ' Guadalajara, Jalisco ',
    });
    expect(parsed).toEqual(VALID);
  });

  it('refuses a short description, a bad email and an empty city', () => {
    expect(profileSchema.safeParse({ ...VALID, description: 'Hola' }).success).toBe(false);
    expect(profileSchema.safeParse({ ...VALID, publicEmail: 'agente@' }).success).toBe(false);
    expect(profileSchema.safeParse({ ...VALID, city: ' ' }).success).toBe(false);
  });

  it('refuses a description over the limit', () => {
    const description = 'a'.repeat(DESCRIPTION_MAX + 1);
    expect(profileSchema.safeParse({ ...VALID, description }).success).toBe(false);
  });
});

describe('profileFieldError', () => {
  it('is undefined for a valid value', () => {
    expect(profileFieldError('description', VALID.description)).toBeUndefined();
    expect(profileFieldError('publicEmail', VALID.publicEmail)).toBeUndefined();
    expect(profileFieldError('city', VALID.city)).toBeUndefined();
  });

  it('says what is wrong in Spanish', () => {
    expect(profileFieldError('description', 'Hola')).toBe('Escribe al menos 20 letras.');
    expect(profileFieldError('publicEmail', 'no-es-correo')).toBe(
      'Revisa que tu correo esté bien escrito.',
    );
    expect(profileFieldError('city', '')).toBe('Escribe tu ciudad.');
  });
});
