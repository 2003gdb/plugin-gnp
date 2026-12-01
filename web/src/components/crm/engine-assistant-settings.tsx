'use client';

import { useState, useTransition } from 'react';
import type { JSX, SubmitEvent } from 'react';
import type { AgentSettingsRow } from '@insurance-agent-platform/contracts';
import type { AssistantControl } from '@/lib/engine-portal/controls';
import { Button, ErrorText } from '@/components/ui';
import { ISSUE_TEXT } from '@/lib/engine-portal/result';
import type { PortalResult } from '@/lib/engine-portal/result';
import { ControlReceipt, ControlRetry } from './control-receipt';
import { useEngineControl } from './use-engine-control';
import type { ControlOperations } from './use-engine-control';

interface AssistantSettingsProps {
  readonly initial: PortalResult<AgentSettingsRow>;
  readonly canControl: boolean;
  readonly afterRefresh?: () => void;
  readonly operations: Omit<ControlOperations, 'reload'> & {
    readonly refresh: () => Promise<PortalResult<AgentSettingsRow>>;
  };
}
function AssistantSwitchForm(props: {
  readonly enabled: boolean | undefined;
  readonly disabled: boolean;
  readonly submit: (action: AssistantControl) => void;
}): JSX.Element {
  function submit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (
      props.disabled ||
      props.enabled === undefined ||
      new FormData(event.currentTarget).get('confirm') !== 'on'
    )
      return;
    props.submit({
      kind: 'set_assistant_enabled',
      action_id: crypto.randomUUID(),
      enabled: !props.enabled,
    });
  }
  return (
    <form key={String(props.enabled)} onSubmit={submit} className="space-y-3">
      <label className="flex gap-2 text-sm">
        <input type="checkbox" name="confirm" required disabled={props.disabled} />
        Confirmo que quiero cambiar el asistente de todos los casos del agente.
      </label>
      <Button type="submit" variant="secondary" disabled={props.disabled}>
        {props.enabled === true ? 'Apagar asistente del motor' : 'Encender asistente del motor'}
      </Button>
    </form>
  );
}
function AssistantState({
  settings,
}: {
  readonly settings: PortalResult<AgentSettingsRow>;
}): JSX.Element {
  return settings.ok ? (
    <p className="font-medium">
      {settings.value.assistant_enabled ? 'Asistente encendido' : 'Asistente apagado'}
    </p>
  ) : (
    <ErrorText>{ISSUE_TEXT[settings.error]}</ErrorText>
  );
}
export function EngineAssistantSettings(props: AssistantSettingsProps): JSX.Element {
  const [settings, setSettings] = useState(props.initial);
  const [refreshing, startRefresh] = useTransition();
  async function reload(): Promise<void> {
    try {
      setSettings(await props.operations.refresh());
      props.afterRefresh?.();
    } catch {
      setSettings({ ok: false, error: 'unavailable' });
    }
  }
  const state = useEngineControl({ ...props.operations, reload });
  const disabled = !props.canControl || !settings.ok || state.pending || state.locked || refreshing;
  return (
    <section aria-label="Configuración general del asistente" className="space-y-3">
      <h2 className="text-sm font-medium text-neutral-500">
        Asistente del motor · todos los casos
      </h2>
      <AssistantState settings={settings} />
      <p className="text-sm text-neutral-600">
        Este interruptor es del agente y afecta sus casos abiertos. No devuelve las conversaciones
        que tengas a cargo ni elimina un rechazo del aviso.
      </p>
      <AssistantSwitchForm
        enabled={settings.ok ? settings.value.assistant_enabled : undefined}
        disabled={disabled}
        submit={state.submit}
      />
      {!props.canControl ? (
        <p className="text-sm">
          Sólo el propietario puede cambiar esta configuración, con una sesión verificada y el
          backend configurado.
        </p>
      ) : null}
      <Button
        variant="secondary"
        disabled={state.pending || refreshing}
        onClick={() => {
          startRefresh(reload);
        }}
      >
        {refreshing ? 'Actualizando…' : 'Actualizar configuración'}
      </Button>
      <ControlReceipt progress={state.progress} />
      <ControlRetry progress={state.progress} pending={state.pending} retry={state.retry} />
    </section>
  );
}
