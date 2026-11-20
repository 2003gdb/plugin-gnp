import { describe, expect, it } from 'vitest';
import { guideScreens, guideValues } from './meta-guide';

const agent = { name: 'Ana Ruiz', email: 'ana@mail.mx', public_email: null, slug: 'ana-ruiz' };

describe('guideValues', () => {
  it('uses the public email when there is one, the account email when not', () => {
    expect(guideValues(agent, 'https://x.mx').email).toBe('ana@mail.mx');
    expect(guideValues({ ...agent, public_email: 'hola@ana.mx' }, 'https://x.mx').email).toBe(
      'hola@ana.mx',
    );
  });

  it('builds the address of the agent page, and has none without a slug', () => {
    expect(guideValues(agent, 'https://x.mx').website).toBe('https://x.mx/agente/ana-ruiz');
    expect(guideValues({ ...agent, slug: null }, 'https://x.mx').website).toBeUndefined();
  });
});

describe('guideScreens', () => {
  const screens = guideScreens(guideValues(agent, 'https://x.mx'));
  const fields = screens.flatMap((screen) => screen.fields);

  it('has screens with unique ids, each with a button', () => {
    expect(new Set(screens.map((s) => s.id)).size).toBe(screens.length);
    expect(screens.every((s) => s.button !== '')).toBe(true);
  });

  it('puts the agent data in the fields that ask for it, copiable', () => {
    const copiable = fields.filter((f) => f.copy !== undefined).map((f) => f.copy);
    expect(copiable).toEqual([
      'Ana Ruiz',
      'ana@mail.mx',
      'https://x.mx/agente/ana-ruiz',
      'Ana Ruiz',
    ]);
  });

  it('does not offer to copy a page address that does not exist yet', () => {
    const none = guideScreens(guideValues({ ...agent, slug: null }, 'https://x.mx'));
    const website = none.flatMap((s) => s.fields).find((f) => f.label === 'Sitio web');
    expect(website?.copy).toBeUndefined();
  });
});
