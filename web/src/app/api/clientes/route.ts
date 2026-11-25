// Next page of the clients list (infinite scroll). Same query params as /clientes, plus `desde`.
// A GET route, not a server action: reads run in parallel with autosaves instead of queueing.
import type { NextRequest } from 'next/server';
import { getCurrentAgent } from '@/lib/auth';
import { listClients } from '@/lib/crm/clients-data';
import { parseListQuery } from '@/lib/crm/list-query';

const MAX_OFFSET = 100_000;

export async function GET(request: NextRequest): Promise<Response> {
  if ((await getCurrentAgent()) === null) {
    return Response.json({ error: 'Tu sesión terminó.' }, { status: 401 });
  }
  const params = Object.fromEntries(request.nextUrl.searchParams);
  const offset = Number(params['desde'] ?? '0');
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_OFFSET) {
    return Response.json({ error: 'Datos no válidos.' }, { status: 400 });
  }
  try {
    return Response.json(await listClients(parseListQuery(params), offset));
  } catch {
    return Response.json({ error: 'No se pudieron cargar más clientes.' }, { status: 500 });
  }
}
