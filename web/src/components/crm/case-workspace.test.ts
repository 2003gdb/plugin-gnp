import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CaseWorkspace } from './case-workspace';
import { FactVersion } from './case-file-values';
import { normalizedValueText } from './normalized-value';
import { CaseList } from './case-list';
import { ContactDataForm } from './contact-data-form';
import { loadCaseFile } from '@/lib/engine-portal/case-file';
import {
  ACTION,
  AT,
  CONVERSATION,
  TENANT,
  fakePortal,
} from '@/lib/engine-portal/test-support/fixture';
import type { PortalResult } from '@/lib/engine-portal/result';
import {
  conversationMessageRowSchema,
  agentNoticeRowSchema,
} from '@insurance-agent-platform/contracts';
import type { ActionAccepted } from '@insurance-agent-platform/contracts';

async function file() {
  const result = await loadCaseFile(fakePortal().client, {
    tenantId: TENANT,
    conversationId: CONVERSATION,
  });
  if (!result.ok) throw new Error('case fixture did not parse');
  return result.value;
}
const noSubmit = (): Promise<PortalResult<ActionAccepted>> =>
  Promise.resolve({ ok: false, error: 'unavailable' });

describe('CRM-01 · concrete case workspace', () => {
  it('shows exact subjects, value, version, source and unconfigured profile without claiming ready', async () => {
    const data = await file();
    const html = renderToStaticMarkup(
      createElement(CaseWorkspace, {
        initial: data,
        canEdit: true,
        operations: {
          submit: noSubmit,
          inspect: noSubmit,
          refresh: () => Promise.resolve({ ok: true as const, value: data }),
        },
      }),
    );
    expect(html).toContain('Solicitud');
    expect(html).toContain('Nissan');
    expect(html).toContain('Versión 1');
    expect(html).toContain('Mensaje del cliente');
    expect(html).toContain('Historial y fuentes');
    expect(html).toContain('Perfil sin configurar');
    expect(html).toContain('No acredita que el caso esté listo');
    expect(html).toContain('Enviar corrección');
    expect(html).not.toContain('Guardado');
    // False/false also occurs in the no-notice trial: flags alone never prove acceptance.
    expect(html).toContain('Sin aviso pendiente ni rechazo registrado');
    expect(html).not.toContain('Aviso aceptado');
  });

  it('refused consent keeps the record visible, disables edits, and calls for human review', async () => {
    const data = await file();
    const html = renderToStaticMarkup(
      createElement(CaseWorkspace, {
        initial: { ...data, status: { ...data.status, consent_refused: true, review: true } },
        canEdit: true,
        operations: {
          submit: noSubmit,
          inspect: noSubmit,
          refresh: () => Promise.resolve({ ok: true as const, value: data }),
        },
      }),
    );
    expect(html).toContain('Uso de datos rechazado');
    expect(html).toContain('Revisión humana requerida');
    expect(html).toContain('Nissan');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Enviar corrección/);
  });

  it('MFA and an empty list are different; every case uses its explicit conversation route', async () => {
    const data = await file();
    const blocked = renderToStaticMarkup(
      createElement(CaseList, { result: { ok: false, error: 'mfa' } }),
    );
    expect(blocked).toContain('href="/verificar"');
    expect(blocked).not.toContain('Aún no hay');
    const shown = renderToStaticMarkup(
      createElement(CaseList, { result: { ok: true, value: [data.status] } }),
    );
    expect(shown).toContain(`href="/clientes/casos/${CONVERSATION}"`);
    expect(shown).toContain('sin teléfono compartido');
  });

  it('legacy contact data has no form or save button and is never the engine case fallback', () => {
    const html = renderToStaticMarkup(
      createElement(ContactDataForm, {
        name: 'Cliente sintético',
        data: { marca: 'Dato antiguo' },
      }),
    );
    expect(html).toContain('Dato antiguo');
    expect(html).not.toContain('<form');
    expect(html).not.toContain('<input');
    expect(html).not.toContain('Guardar');
  });

  it('shows the normalized field value separately from a multi-field source quote', async () => {
    const data = await file();
    const version = data.versions[0];
    if (version === undefined) throw new Error('fixture version missing');
    const html = renderToStaticMarkup(
      createElement(FactVersion, {
        row: {
          ...version,
          value_original: 'Circulo en carretera, lo guardo en cochera y es automático',
          value_normalized: { kind: 'text', text: 'automatico' },
        },
      }),
    );
    expect(html).toContain('font-medium">automatico</p>');
    expect(html).toContain('Texto de origen: Circulo en carretera');
    expect(normalizedValueText({ kind: 'none' })).toBe('Ninguno declarado');
    expect(
      normalizedValueText({
        kind: 'postal_location',
        locality: 'Coyoacán',
        postalCode: { absent: 'REFUSED' },
      }),
    ).toBe('Coyoacán · Código postal: prefirió no responder');
    expect(normalizedValueText({ kind: 'future' })).toContain('no compatible');
  });
  it('missing catalog is an explicit read-only condition, never a hardcoded editor fallback', async () => {
    const data = await file();
    const html = renderToStaticMarkup(
      createElement(CaseWorkspace, {
        initial: { ...data, catalog: { ok: false, error: 'not_configured' } },
        canEdit: true,
        operations: {
          submit: noSubmit,
          inspect: noSubmit,
          refresh: () => Promise.resolve({ ok: true as const, value: data }),
        },
      }),
    );
    expect(html).toContain('No está disponible el catálogo de captura');
    expect(html).toContain('Nissan');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Enviar corrección/);
  });
  it.each(['failed', 'sent', 'unknown', null] as const)(
    'shows delivery failure only from the message delivery_status %s',
    async (deliveryStatus) => {
      const message = conversationMessageRowSchema.parse({
        tenant_id: TENANT,
        conversation_id: CONVERSATION,
        message_id: ACTION,
        direction: deliveryStatus === null ? 'inbound' : 'outbound',
        author: deliveryStatus === null ? 'customer' : 'agent',
        body_text: 'Mensaje sintético con entrega rechazada',
        redactions: [],
        group_id: null,
        question_ids: [],
        template_name: null,
        delivery_status: deliveryStatus,
        error_code: '131026',
        error_title: 'INTERNAL_SYNTHETIC_PROVIDER_ERROR',
        created_at: AT,
        status_at: AT,
        sent_by_user_id: deliveryStatus === null ? null : TENANT,
      });
      const unrelatedNotice = agentNoticeRowSchema.parse({
        tenant_id: TENANT,
        conversation_id: CONVERSATION,
        notice_id: ACTION,
        kind: 'reply_not_sent',
        question_id: null,
        turn: 2,
        created_at: AT,
        part_key: null,
      });
      const data = {
        ...(await file()),
        messages: [message],
        notices: deliveryStatus === 'sent' ? [unrelatedNotice] : [],
      };
      const html = renderToStaticMarkup(
        createElement(CaseWorkspace, {
          initial: data,
          canEdit: false,
          operations: {
            submit: noSubmit,
            inspect: noSubmit,
            refresh: () => Promise.resolve({ ok: true as const, value: data }),
          },
        }),
      );
      expect(html).toContain(message.body_text);
      expect(html).not.toContain('131026');
      expect(html).not.toContain('INTERNAL_SYNTHETIC_PROVIDER_ERROR');
      if (deliveryStatus === 'failed') expect(html).toContain('No enviado');
      else expect(html).not.toContain('No enviado');
      // A notice for a different send never assigns a failed status to this sent message.
      if (deliveryStatus === 'sent') expect(html).toContain('Respuesta sin enviar');
    },
  );
});
