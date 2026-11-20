// Reads what an agent's public page shows. Visitors have no session, so the only source is the
// database function agent_page, which returns the public fields and nothing else.
import 'server-only';
import { cache } from 'react';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { logger } from '@/platform/logger';
import { SLUG_PATTERN } from './slug';

const MAX_SLUG = 60;

const AgentPageRow = z.object({
  name: z.string(),
  description: z.string().nullable(),
  public_email: z.string().nullable(),
  city: z.string().nullable(),
  whatsapp_phone: z.string().nullable(),
});

export type AgentPage = z.infer<typeof AgentPageRow>;

/** The page for this address, or null when no agent has it. Cached per request. */
export const loadAgentPage = cache(async (slug: string): Promise<AgentPage | null> => {
  if (slug.length > MAX_SLUG || !SLUG_PATTERN.test(slug)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('agent_page', { p_slug: slug });
  if (error !== null) {
    logger.error('agent_page_failed', { error });
    throw new Error('No se pudo cargar esta página.');
  }
  return z.array(AgentPageRow).parse(data)[0] ?? null;
});
