import 'server-only';
import { createClient } from '@/lib/supabase/server';
import { logger } from '@/platform/logger';
import type { MetadataStored, MetadataWrite } from './metadata';

/** User JWT/RLS plus explicit owner and compare-and-swap predicates. No service client. */
export async function compareAndSaveMetadata(write: MetadataWrite): Promise<MetadataStored> {
  const db = await createClient();
  const result = await db
    .from('contacts')
    .update(write.patch)
    .eq('id', write.contactId)
    .eq('agent_id', write.tenantId)
    .eq('updated_at', write.expectedUpdatedAt)
    .select('id,updated_at')
    .maybeSingle();
  if (result.error !== null) {
    logger.error('contact_metadata_save_failed', { code: result.error.code });
    return { status: 'unavailable' };
  }
  if (result.data !== null) return { status: 'saved', updatedAt: result.data.updated_at };
  const current = await db
    .from('contacts')
    .select('id')
    .eq('id', write.contactId)
    .eq('agent_id', write.tenantId)
    .maybeSingle();
  if (current.error !== null) {
    logger.error('contact_metadata_read_failed', { code: current.error.code });
    return { status: 'unavailable' };
  }
  return { status: current.data === null ? 'missing' : 'conflict' };
}
