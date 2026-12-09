import { describe, expect, it } from 'vitest';
import { nextOnboardingAction, ONBOARDING_COMPLETE_STEP, profileSchema } from './profile.ts';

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

describe('nextOnboardingAction', () => {
  it('shows the profile step when the agent has not finished onboarding and has no type', () => {
    expect(nextOnboardingAction({ onboarding_step: 1, agent_type: null })).toBe('show_profile');
    expect(nextOnboardingAction({ onboarding_step: 2, agent_type: null })).toBe('show_profile');
  });

  it('completes onboarding and redirects to CRM when profile is already saved', () => {
    expect(nextOnboardingAction({ onboarding_step: 1, agent_type: 'agente' })).toBe(
      'complete_and_redirect_crm',
    );
    expect(nextOnboardingAction({ onboarding_step: 2, agent_type: 'corredor' })).toBe(
      'complete_and_redirect_crm',
    );
  });

  it('redirects directly to CRM when onboarding is already complete', () => {
    expect(
      nextOnboardingAction({ onboarding_step: ONBOARDING_COMPLETE_STEP, agent_type: 'agente' }),
    ).toBe('redirect_crm');
    expect(
      nextOnboardingAction({ onboarding_step: ONBOARDING_COMPLETE_STEP, agent_type: null }),
    ).toBe('redirect_crm');
  });
});
