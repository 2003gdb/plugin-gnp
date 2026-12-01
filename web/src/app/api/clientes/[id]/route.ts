// One client's full detail for the side panel; prefetched on hover so the panel opens complete.
import { readAgendaSession, AgendaAccessError } from '@/lib/crm/agenda-session';
import { ISSUE_TEXT } from '@/lib/engine-portal/result';
import { loadClientDetail } from '@/lib/crm/clients-data';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  _request: Request,
  { params }: RouteContext<'/api/clientes/[id]'>,
): Promise<Response> {
  const { id } = await params;
  if (!UUID.test(id))
    return Response.json({ error: 'No encontramos este cliente.' }, { status: 404 });
  const access = await readAgendaSession();
  if (!access.ok)
    return Response.json(
      { error: ISSUE_TEXT[access.error] },
      {
        status: access.error === 'session' ? 401 : 403,
        headers: { 'Cache-Control': 'private, no-store' },
      },
    );
  try {
    const detail = await loadClientDetail(id);
    if (detail === null)
      return Response.json({ error: 'No encontramos este cliente.' }, { status: 404 });
    return Response.json(detail, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    if (error instanceof AgendaAccessError)
      return Response.json(
        { error: ISSUE_TEXT[error.issue] },
        {
          status: error.issue === 'session' ? 401 : 403,
          headers: { 'Cache-Control': 'private, no-store' },
        },
      );
    return Response.json({ error: 'No se pudo cargar este cliente.' }, { status: 500 });
  }
}
