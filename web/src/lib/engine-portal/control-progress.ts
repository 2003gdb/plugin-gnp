import type {
  ActionAccepted,
  PortalAction,
  PortalActionKind,
} from '@insurance-agent-platform/contracts';
import type { EngineControl } from './controls';
import type { PortalFailure, PortalResult } from './result';

export interface ControlProgress<Action extends PortalAction = EngineControl> {
  readonly action?: Action;
  readonly receipt?: ActionAccepted;
  readonly failure?: PortalFailure;
  readonly uncertain?: true;
}
/** A failed retry cannot prove that an earlier unanswered POST did not commit. */
export function controlLocked<Action extends PortalAction>(
  progress: ControlProgress<Action>,
): boolean {
  if (progress.action === undefined) return false;
  if (progress.receipt !== undefined) return progress.receipt.status === 'pending';
  return progress.uncertain === true || progress.failure?.definitive !== true;
}
export function receiveControl<Action extends PortalAction>(
  progress: ControlProgress<Action>,
  result: PortalResult<ActionAccepted>,
): ControlProgress<Action> {
  if (
    result.ok &&
    progress.action !== undefined &&
    result.value.action_id !== progress.action.action_id
  )
    return { ...progress, failure: { ok: false, error: 'invalid_data' }, uncertain: true };
  if (result.ok)
    return {
      ...(progress.action === undefined ? {} : { action: progress.action }),
      receipt: result.value,
    };
  const uncertain = progress.uncertain === true || result.definitive !== true;
  return { ...progress, failure: result, ...(uncertain ? { uncertain: true } : {}) };
}
export const CONTROL_LABEL = {
  send_agent_message: 'Mensaje humano',
  pause_assistant: 'Tomar control',
  release_conversation: 'Devolver al asistente',
  set_assistant_enabled: 'Configuración general del asistente',
} as const;

export function controlActionLabel(kind: PortalActionKind): string {
  const labels: Readonly<Partial<Record<PortalActionKind, string>>> = CONTROL_LABEL;
  return labels[kind] ?? 'Solicitud';
}
