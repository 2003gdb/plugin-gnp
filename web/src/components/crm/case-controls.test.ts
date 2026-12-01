import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ActionAccepted, AgentSettingsRow } from '@insurance-agent-platform/contracts';
import type { PortalResult } from '@/lib/engine-portal/result';
import { loadCaseFile } from '@/lib/engine-portal/case-file';
import { caseControlSchema } from '@/lib/engine-portal/controls';
import { ACTION, CONVERSATION, TENANT, fakePortal } from '@/lib/engine-portal/test-support/fixture';
import { CaseControls } from './case-controls';
import { ControlReceipt } from './control-receipt';
import { EngineAssistantSettings } from './engine-assistant-settings';

const noAction = (): Promise<PortalResult<ActionAccepted>> =>
  Promise.resolve({ ok: false, error: 'unavailable' });
const operations = { submit: noAction, inspect: noAction, reload: () => Promise.resolve() };
async function status() {
  const loaded = await loadCaseFile(fakePortal().client, {
    tenantId: TENANT,
    conversationId: CONVERSATION,
  });
  if (!loaded.ok) throw new Error('synthetic case missing');
  return loaded.value.status;
}
function disabled(html: string, label: string) {
  const tag = [...html.matchAll(/<button\b[^>]*>[^<]*<\/button>/gu)].find(([text]) =>
    text.includes(label),
  )?.[0];
  if (tag === undefined) throw new Error(`button absent: ${label}`);
  return tag.includes('disabled=""');
}

describe('CRM-01 B3 · real control components', () => {
  it('refusal keeps human response and pause available but blocks returning to automatic', async () => {
    const html = renderToStaticMarkup(
      createElement(CaseControls, {
        status: { ...(await status()), consent_refused: true },
        enabled: true,
        operations,
      }),
    );
    expect(disabled(html, 'Enviar respuesta humana')).toBe(false);
    expect(disabled(html, 'Tomar control')).toBe(false);
    expect(disabled(html, 'Devolver al asistente')).toBe(true);
    expect(html).toContain('El uso automático está detenido por rechazo');
    expect(html).toContain('Respuesta humana');
    expect(html).not.toContain('Aviso aceptado');
  });
  it('pending preserves the notice and allows returning an already human-held case to its engine guard', async () => {
    const html = renderToStaticMarkup(
      createElement(CaseControls, {
        status: { ...(await status()), consent_pending: true, agent_talking: true },
        enabled: true,
        operations,
      }),
    );
    expect(disabled(html, 'Devolver al asistente')).toBe(false);
    expect(html).toContain('aceptación del aviso antes de recopilar datos');
    expect(html).not.toContain('Recopilación terminada');
  });
  it('a missing action connection disables every new control without using the legacy bot', async () => {
    const html = renderToStaticMarkup(
      createElement(CaseControls, { status: await status(), enabled: false, operations }),
    );
    for (const label of ['Enviar respuesta humana', 'Tomar control', 'Devolver al asistente'])
      expect(disabled(html, label)).toBe(true);
    expect(html).toContain('Los controles no están disponibles');
  });
  it.each(['pending', 'done', 'rejected'] as const)(
    'renders a %s receipt without claiming WhatsApp delivery',
    (status) => {
      const action = caseControlSchema.parse({
        kind: 'send_agent_message',
        action_id: ACTION,
        conversation_id: CONVERSATION,
        text: 'Synthetic manual reply',
      });
      const receipt =
        status === 'rejected'
          ? { action_id: ACTION, status, reason: 'service_window_closed' as const }
          : { action_id: ACTION, status };
      const html = renderToStaticMarkup(
        createElement(ControlReceipt, { progress: { action, receipt } }),
      );
      expect(html).toContain(ACTION);
      expect(html).toContain(
        status === 'pending'
          ? 'En cola; todavía no se ha aplicado'
          : status === 'done'
            ? 'La entrega de WhatsApp se comprueba por separado'
            : 'Rechazada: La ventana de envío de WhatsApp está cerrada',
      );
      expect(html).not.toContain('Mensaje entregado');
    },
  );
  it('global settings show the motor state and scope, without a legacy boolean fallback', () => {
    const initial: PortalResult<AgentSettingsRow> = {
      ok: true,
      value: {
        tenant_id: TENANT,
        assistant_enabled: false,
        assistant_changed_at: null,
        assistant_changed_by_user_id: null,
      },
    };
    const html = renderToStaticMarkup(
      createElement(EngineAssistantSettings, {
        initial,
        canControl: true,
        operations: {
          submit: noAction,
          inspect: noAction,
          refresh: () => Promise.resolve(initial),
        },
      }),
    );
    expect(html).toContain('Asistente apagado');
    expect(html).toContain('todos los casos');
    expect(html).toContain('Confirmo que quiero cambiar');
    expect(html).toMatch(/<input(?=[^>]*name="confirm")(?=[^>]*required="")[^>]*>/u);
    expect(disabled(html, 'Encender asistente del motor')).toBe(false);
    const unavailable = renderToStaticMarkup(
      createElement(EngineAssistantSettings, {
        initial: { ok: false, error: 'mfa' },
        canControl: false,
        operations: {
          submit: noAction,
          inspect: noAction,
          refresh: () => Promise.resolve(initial),
        },
      }),
    );
    expect(unavailable).toContain('segundo factor');
    expect(disabled(unavailable, 'Encender asistente del motor')).toBe(true);
    expect(unavailable).not.toContain('Asistente encendido');
  });
});
