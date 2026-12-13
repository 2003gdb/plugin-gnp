// Opens or downloads one private client document after verifying the signed-in agent (or admin
// "ver como") owns it, redirecting to a short-lived signed Storage URL.
import { NextResponse } from 'next/server';
import { CLIENT_DOCUMENTS_BUCKET } from '@/lib/crm/client-documents';
import { actorFor } from '@/lib/crm/portfolio-actor';
import { createAdminClient } from '@/lib/supabase/admin';
import { logger } from '@/platform/logger';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NO_STORE = { 'Cache-Control': 'private, no-store' };
const SIGNED_URL_TTL_SECONDS = 60;

export async function GET(
  request: Request,
  { params }: RouteContext<'/api/clientes/documentos/[id]'>,
): Promise<Response> {
  const { id } = await params;
  if (!UUID.test(id)) {
    return Response.json({ error: 'No encontramos este documento.' }, { status: 404, headers: NO_STORE });
  }
  const url = new URL(request.url);
  const agentId = url.searchParams.get('agentId') ?? undefined;
  const download = url.searchParams.get('download') === '1';

  const who = await actorFor(agentId, 'read');
  if (who === null) {
    return Response.json(
      { error: 'No tienes permiso para ver este documento.' },
      { status: agentId === undefined ? 401 : 404, headers: NO_STORE },
    );
  }

  const db = createAdminClient();
  const { data: doc, error } = await db
    .from('client_documents')
    .select('storage_path, file_name')
    .eq('id', id)
    .eq('agent_id', who.agent)
    .maybeSingle();

  if (error !== null) {
    logger.error('document_lookup_failed', { code: error.code });
    return Response.json(
      { error: 'No se pudo cargar este documento.' },
      { status: 500, headers: NO_STORE },
    );
  }
  if (doc === null) {
    return Response.json({ error: 'No encontramos este documento.' }, { status: 404, headers: NO_STORE });
  }

  const { data: signed, error: signError } = await db.storage
    .from(CLIENT_DOCUMENTS_BUCKET)
    .createSignedUrl(
      doc.storage_path,
      SIGNED_URL_TTL_SECONDS,
      download ? { download: doc.file_name } : undefined,
    );

  if (signError !== null) {
    logger.error('document_sign_failed', { status: signError.message });
    return Response.json(
      { error: 'No se pudo abrir este documento.' },
      { status: 500, headers: NO_STORE },
    );
  }

  return NextResponse.redirect(signed.signedUrl, { status: 302, headers: NO_STORE });
}
