// Compatibility URL only. The central receiver owns ingestion, queueing and acknowledgement.
import { kapsoWebhookSecret } from '@/lib/env';
import { relayKapsoWebhook } from '@/lib/whatsapp/webhook-relay';
import { enginePortalConfig } from '@/platform/config/engine-portal';

export async function POST(request: Request): Promise<Response> {
  try {
    return await relayKapsoWebhook(request, {
      ...enginePortalConfig(),
      secret: kapsoWebhookSecret(),
    });
  } catch {
    return Response.json(
      { error: 'central_receiver_not_configured' },
      {
        status: 503,
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  }
}
