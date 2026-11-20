import type { Agent } from '@/types';

/** Where "Intentar de nuevo" goes: onboarding while it is not finished, settings after that. */
export function retryHref(agent: Pick<Agent, 'onboarding_step'> | null): string {
  return agent !== null && agent.onboarding_step >= 3 ? '/ajustes' : '/bienvenida';
}
