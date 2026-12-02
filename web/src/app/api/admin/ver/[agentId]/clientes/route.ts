// Next page of an agent's clients in an admin's "ver como": the same list, filters and search as
// /api/clientes. Anyone who is not an admin gets a plain 404, so the route is not revealed.
import type { NextRequest } from 'next/server';
import { currentAdmin, isUuid } from '@/lib/admin/admins';
import { viewedClients } from '@/lib/admin/view-as';
import { parseListQuery } from '@/lib/crm/list-query';

const MAX_OFFSET = 100_000;
const NO_STORE = { 'Cache-Control': 'private, no-store' };

export async function GET(
  request: NextRequest,
  { params }: RouteContext<'/api/admin/ver/[agentId]/clientes'>,
): Promise<Response> {
  const { agentId } = await params;
  const admin = await currentAdmin();
  if (admin === null || !isUuid(agentId))
    return Response.json({ error: 'No encontrado.' }, { status: 404, headers: NO_STORE });
  const query = Object.fromEntries(request.nextUrl.searchParams);
  const offset = Number(query['desde'] ?? '0');
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_OFFSET)
    return Response.json({ error: 'Datos no válidos.' }, { status: 400, headers: NO_STORE });
  try {
    return Response.json(await viewedClients(agentId, parseListQuery(query), offset), {
      headers: NO_STORE,
    });
  } catch {
    return Response.json(
      { error: 'No se pudieron cargar más clientes.' },
      { status: 500, headers: NO_STORE },
    );
  }
}
