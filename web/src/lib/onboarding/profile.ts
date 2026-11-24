// What the agent tells us in the first onboarding screen: their name and whether they are an agent or
// a broker. The same rules check the screen in the browser and the answer again in the server action.
import { z } from 'zod';

const NAME_MIN = 2;
const NAME_MAX = 80;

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
