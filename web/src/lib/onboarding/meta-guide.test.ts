import { describe, expect, it } from 'vitest';
import { guideScreens, guideValues } from './meta-guide';

const agent = { name: 'Ana Ruiz', email: 'ana@mail.mx' };

describe('guideScreens', () => {
  const screens = guideScreens(guideValues(agent));
  const fields = screens.flatMap((screen) => screen.fields);

  it('has screens with unique ids, each with a button', () => {
    expect(new Set(screens.map((s) => s.id)).size).toBe(screens.length);
    expect(screens.every((s) => s.button !== '')).toBe(true);
  });

  it('puts the agent data in the fields that ask for it, copiable', () => {
    const copiable = fields.filter((f) => f.copy !== undefined).map((f) => f.copy);
    expect(copiable).toEqual(['Ana Ruiz', 'ana@mail.mx', 'Ana Ruiz']);
  });

  it('no longer points to a web page of the agent', () => {
    expect(fields.some((f) => f.label === 'Sitio web')).toBe(false);
  });
});
