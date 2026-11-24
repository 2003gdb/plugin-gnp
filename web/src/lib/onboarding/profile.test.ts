import { describe, expect, it } from 'vitest';
import { profileSchema } from './profile.ts';

describe('profileSchema', () => {
  it('accepts a name and a type, and trims the name', () => {
    expect(profileSchema.parse({ name: '  Ana Ruiz ', agentType: 'corredor' })).toEqual({
      name: 'Ana Ruiz',
      agentType: 'corredor',
    });
  });

  it('refuses an empty name and a missing or unknown type', () => {
    expect(profileSchema.safeParse({ name: ' ', agentType: 'agente' }).success).toBe(false);
    expect(profileSchema.safeParse({ name: 'Ana' }).success).toBe(false);
    expect(profileSchema.safeParse({ name: 'Ana', agentType: 'otro' }).success).toBe(false);
  });
});
