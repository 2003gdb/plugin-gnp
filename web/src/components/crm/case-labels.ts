import type {
  ActionRejectionReason,
  AgentNoticeRow,
  CrmStage,
  ConversationPendingRow,
} from '@insurance-agent-platform/contracts';

export const CASE_STAGE: Readonly<Record<CrmStage, string>> = {
  nuevo: 'Nuevo',
  en_proceso: 'En proceso',
  listo: 'Listo para cotizar',
  cotizado: 'Cotizado',
  cerrado: 'Cerrado',
  requiere_agente: 'Requiere a César',
};
export const PROFILE_STATE: Readonly<Record<ConversationPendingRow['state'], string>> = {
  PROFILE_NOT_VALIDATED: 'Perfil sin validar',
  DATA_PENDING: 'Faltan datos',
  HUMAN_REVIEW: 'Requiere revisión humana',
  READY_TO_QUOTE: 'Listo para cotizar',
  QUOTED: 'Cotizado',
  NOT_COMPATIBLE_WITH_THIS_PRODUCT: 'No compatible con este producto',
};
export const REJECTION_TEXT: Readonly<Record<ActionRejectionReason, string>> = {
  version_conflict: 'El dato cambió. Actualiza y revisa la nueva versión.',
  unknown_subject: 'El sujeto ya no está disponible en este caso.',
  incompatible_subject: 'El dato no corresponde al sujeto elegido.',
  field_needs_subject: 'Falta indicar a quién corresponde el dato.',
  event_not_allowed: 'El caso no admite este cambio en su situación actual.',
  service_window_closed: 'La ventana de envío de WhatsApp está cerrada.',
  processing_failed: 'No se pudo aplicar. Revisa el expediente antes de intentar otra vez.',
};
export const NOTICE_TEXT: Readonly<Record<AgentNoticeRow['kind'], string>> = {
  customer_message: 'Nuevo mensaje del cliente',
  contact_correction: 'Corrección del contacto',
  correction: 'Dato corregido',
  data_rights: 'Solicitud sobre el uso de datos',
  urgent: 'Atención urgente',
  consent_pending: 'Aviso de privacidad pendiente',
  sensitive_data: 'Dato sensible omitido',
  window_closed: 'Ventana de envío cerrada',
  reply_not_sent: 'Respuesta sin enviar',
  event_failed: 'Entrada sin procesar',
  reply_unconfirmed: 'Envío sin confirmar',
  identity_unresolved: 'Identidad pendiente de resolver',
};
