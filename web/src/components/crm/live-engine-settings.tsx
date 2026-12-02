'use client';
import { useRouter } from 'next/navigation';
import type { JSX } from 'react';
import type { AgentSettingsRow } from '@insurance-agent-platform/contracts';
import type { PortalResult } from '@/lib/engine-portal/result';
import {
  changeEngineAssistant,
  checkEngineControl,
  refreshEngineAssistant,
  refreshViewedEngineAssistant,
} from '@/app/actions/case-controls';
import { EngineAssistantSettings } from './engine-assistant-settings';
/** Refresh the server shell only after the setting was read again, never optimistically on click. */
export function LiveEngineSettings(props: {
  initial: PortalResult<AgentSettingsRow>;
  canControl: boolean;
  /** The agent an admin is looking at ("ver como"): refresh reads that agent's setting. */
  viewAs?: string | undefined;
}): JSX.Element {
  const router = useRouter();
  const { viewAs } = props;
  return (
    <EngineAssistantSettings
      initial={props.initial}
      canControl={props.canControl}
      afterRefresh={() => {
        router.refresh();
      }}
      operations={{
        submit: changeEngineAssistant,
        inspect: checkEngineControl,
        refresh:
          viewAs === undefined
            ? refreshEngineAssistant
            : () => refreshViewedEngineAssistant(viewAs),
      }}
    />
  );
}
