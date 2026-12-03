// One client's panel in an admin's "ver como", the same as /api/clientes/[id] shows the agent. Anyone
// who is not an admin gets a plain 404.
import { currentAdmin, isUuid } from '@/lib/admin/admins';
import { viewedClient } from '@/lib/admin/view-as';

const NO_STORE = { 'Cache-Control': 'private, no-store' };
const NOT_FOUND = { error: 'No encontramos este cliente.' };

export async function GET(
  _request: Request,
  { params }: RouteContext<'/api/admin/ver/[agentId]/clientes/[id]'>,
): Promise<Response> {
  const { agentId, id } = await params;
  const admin = await currentAdmin();
  if (admin === null || !isUuid(agentId) || !isUuid(id))
    return Response.json(NOT_FOUND, { status: 404, headers: NO_STORE });
  try {
    const detail = await viewedClient(admin.id, agentId, id);
    if (detail === null) return Response.json(NOT_FOUND, { status: 404, headers: NO_STORE });
    return Response.json(detail, { headers: NO_STORE });
  } catch {
    return Response.json(
      { error: 'No se pudo cargar este cliente.' },
      { status: 500, headers: NO_STORE },
    );
  }
}
