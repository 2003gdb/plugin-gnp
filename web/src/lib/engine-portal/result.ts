import type { ProblemReason } from '@insurance-agent-platform/contracts';

export type PortalIssue =
  | 'session'
  | 'mfa'
  | 'forbidden'
  | 'not_found'
  | 'unavailable'
  | 'invalid_data'
  | 'stale'
  | 'consent_pending'
  | 'consent_refused'
  | 'version_conflict'
  | 'unknown_subject'
  | 'incompatible_subject'
  | 'sensitive_data'
  | 'not_capturable'
  | 'not_configured'
  | 'service_window_closed'
  | 'action_id_reused'
  | 'action_invalid'
  | 'legacy_contact_not_found'
  | 'legacy_contact_conflict'
  | 'legacy_contact_link_unavailable';

export interface PortalFailure {
  readonly ok: false;
  readonly error: PortalIssue;
  /** A validated pre-queue refusal; absent for transport errors or untrusted responses. */
  readonly definitive?: true;
  readonly reason?: ProblemReason;
}
export type PortalResult<T> = { readonly ok: true; readonly value: T } | PortalFailure;

export const ISSUE_TEXT: Readonly<Record<PortalIssue, string>> = {
  session: 'Tu sesión terminó. Vuelve a entrar.',
  mfa: 'Verifica tu sesión con el segundo factor para consultar el expediente.',
  forbidden: 'Tu sesión no tiene permiso para esta operación.',
  not_found: 'No encontramos este caso en tu cuenta. No se creó ningún expediente.',
  unavailable:
    'No se confirmó la operación con el motor. Actualiza y consulta el estado antes de repetir una solicitud enviada.',
  invalid_data:
    'La respuesta no pudo validarse. Actualiza el expediente y consulta el estado de cualquier solicitud enviada.',
  stale: 'El expediente cambió mientras se consultaba. Actualiza para leer una versión completa.',
  consent_pending: 'El aviso sigue pendiente. No se pueden capturar datos desde esta pantalla.',
  consent_refused:
    'El cliente rechazó el uso de sus datos. El seguimiento automático está detenido y César debe revisar el caso.',
  version_conflict:
    'El dato cambió. Actualiza el expediente y revisa la versión actual antes de corregir.',
  unknown_subject:
    'La persona o el vehículo ya no corresponde a este caso. Actualiza el expediente.',
  incompatible_subject: 'Este dato no corresponde al sujeto elegido.',
  sensitive_data: 'El cambio contiene datos de tarjeta o seguridad que no se pueden guardar.',
  not_capturable: 'Este campo lo mantiene el sistema y no se corrige desde esta pantalla.',
  legacy_contact_not_found: 'El contacto elegido no está disponible en tu cuenta.',
  legacy_contact_conflict:
    'Este caso ya tiene un vínculo distinto. Actualiza y revisa antes de volver a intentarlo.',
  legacy_contact_link_unavailable:
    'El vínculo con contactos todavía no está habilitado en este entorno.',
  service_window_closed:
    'La ventana de WhatsApp está cerrada. Para escribir fuera de ella hace falta una plantilla aprobada.',
  action_id_reused:
    'Este identificador ya corresponde a otra solicitud. Revisa su resultado antes de crear una nueva.',
  action_invalid:
    'El servidor rechazó la solicitud antes de ponerla en cola. Revisa el contenido y vuelve a enviarla.',
  not_configured: 'La conexión con el motor todavía no está configurada.',
};
