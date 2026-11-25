// One client's full detail for the side panel; prefetched on hover so the panel opens complete.
import { getCurrentAgent } from '@/lib/auth';
import { loadClientDetail } from '@/lib/crm/clients-data';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  _request: Request,
  { params }: RouteContext<'/api/clientes/[id]'>,
): Promise<Response> {
  const { id } = await params;
  if (!UUID.test(id)) return Response.json({ error: 'No encontramos este cliente.' }, { status: 404 });
  if ((await getCurrentAgent()) === null) {
    return Response.json({ error: 'Tu sesión terminó.' }, { status: 401 });
  }
  try {
    const detail = await loadClientDetail(id);
    if (detail === null) return Response.json({ error: 'No encontramos este cliente.' }, { status: 404 });
    return Response.json(detail, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch {
    return Response.json({ error: 'No se pudo cargar este cliente.' }, { status: 500 });
  }
}
