// Next page of the clients list (infinite scroll). Same query params as /clientes, plus `desde`.
// A GET route, not a server action: reads run in parallel with autosaves instead of queueing.
import type { NextRequest } from 'next/server';
import { readAgendaSession, AgendaAccessError } from '@/lib/crm/agenda-session';
import { ISSUE_TEXT } from '@/lib/engine-portal/result';
import { listClients } from '@/lib/crm/clients-data';
import { parseListQuery } from '@/lib/crm/list-query';

const MAX_OFFSET = 100_000;

export async function GET(request: NextRequest): Promise<Response> {
  const access = await readAgendaSession();
  if (!access.ok)
    return Response.json(
      { error: ISSUE_TEXT[access.error] },
      {
        status: access.error === 'session' ? 401 : 403,
        headers: { 'Cache-Control': 'private, no-store' },
      },
    );
  const params = Object.fromEntries(request.nextUrl.searchParams);
  const offset = Number(params['desde'] ?? '0');
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_OFFSET) {
    return Response.json({ error: 'Datos no válidos.' }, { status: 400 });
  }
  try {
    return Response.json(await listClients(parseListQuery(params), offset), {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (error) {
    if (error instanceof AgendaAccessError)
      return Response.json(
        { error: ISSUE_TEXT[error.issue] },
        {
          status: error.issue === 'session' ? 401 : 403,
          headers: { 'Cache-Control': 'private, no-store' },
        },
      );
    return Response.json({ error: 'No se pudieron cargar más clientes.' }, { status: 500 });
  }
}
