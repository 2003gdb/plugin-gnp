// Filtered clients and additional pages. Same query params as /clientes, plus `desde`.
// A GET route, not a server action: reads run in parallel with autosaves instead of queueing.
import type { NextRequest } from 'next/server';
import { readCrmSession } from '@/lib/crm/agenda-session';
import { loadCarrierPolicySnapshot } from '@/lib/crm/attention-queue-data';
import { ISSUE_TEXT } from '@/lib/engine-portal/result';
import { queryClients, queryInsurers, queryMatchingClientIds } from '@/lib/crm/clients-data';
import { loadAttention } from '@/lib/crm/attention';
import { createClient } from '@/lib/supabase/server';
import { queryOpportunities } from '@/lib/crm/opportunities-data';
import { parseListQuery } from '@/lib/crm/list-query';

const MAX_OFFSET = 100_000;
const headers = { 'Cache-Control': 'private, no-store' };

export async function GET(request: NextRequest): Promise<Response> {
  const access = await readCrmSession();
  if (!access.ok)
    return Response.json(
      { error: ISSUE_TEXT[access.error] },
      {
        status: access.error === 'session' ? 401 : 403,
        headers,
      },
    );
  const params = Object.fromEntries(request.nextUrl.searchParams);
  const offset = Number(params['desde'] ?? '0');
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_OFFSET) {
    return Response.json({ error: 'Datos no válidos.' }, { status: 400, headers });
  }
  try {
    const query = parseListQuery(params);
    const db = await createClient();
    const attentionInput = {
      db,
      agentId: access.value.agentId,
      session: access.value.engineSession,
      hasBotEngine: access.value.hasBotEngine,
    };
    if (params['metadatos'] === '1') {
      const [insurers, opportunities, { counts }] = await Promise.all([
        queryInsurers(db, access.value.agentId),
        queryOpportunities(db, access.value.agentId),
        loadAttention({ ...attentionInput, filter: null }),
      ]);
      return Response.json({ insurers, opportunities, counts }, { headers });
    }
    if (params['coincidencias'] === '1') {
      const ids = await queryMatchingClientIds(db, access.value.agentId, query);
      return Response.json({ ids }, { headers });
    }
    if (query.attention !== null) {
      const { rows, ...attention } = await loadAttention({
        ...attentionInput,
        filter: query.attention,
      });
      return Response.json({ rows, more: false, attention }, { headers });
    }
    // Not awaited: the clients read runs while the carrier reports load.
    const carrierSnapshot = loadCarrierPolicySnapshot(access.value.agentId);
    return Response.json(
      await queryClients(db, access.value.agentId, { query, offset, carrierSnapshot }),
      { headers },
    );
  } catch {
    return Response.json(
      { error: 'No se pudieron cargar los clientes.' },
      { status: 500, headers },
    );
  }
}
