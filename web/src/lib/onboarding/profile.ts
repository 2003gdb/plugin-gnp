// Onboarding screen: the agent's name and whether they are an agent or a broker.
// The same rules check the screen in the browser and the answer again in the server action.
import { z } from 'zod';

const NAME_MIN = 2;
const NAME_MAX = 80;

export const ONBOARDING_COMPLETE_STEP = 3;

export const AGENT_TYPES = [
  { value: 'agente', label: 'Agente' },
  { value: 'corredor', label: 'Corredor' },
] as const;
export type AgentType = (typeof AGENT_TYPES)[number]['value'];

export const profileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(NAME_MIN, 'Escribe tu nombre.')
    .max(NAME_MAX, 'Ese nombre es muy largo.'),
  agentType: z.enum(['agente', 'corredor'], 'Elige si eres agente o corredor.'),
});

export type Profile = z.infer<typeof profileSchema>;

export type OnboardingAction = 'redirect_crm' | 'show_profile' | 'complete_and_redirect_crm';

/** Decides what /bienvenida should do for an agent: once their profile is saved, they enter the CRM. */
export function nextOnboardingAction(agent: {
  onboarding_step: number;
  agent_type: string | null;
}): OnboardingAction {
  if (agent.onboarding_step >= ONBOARDING_COMPLETE_STEP) return 'redirect_crm';
  if (agent.agent_type === null) return 'show_profile';
  return 'complete_and_redirect_crm';
}
