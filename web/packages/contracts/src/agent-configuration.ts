// The agent's configuration (decided by the orchestrator on 2026-11-12): the values of the markers that
// the spec texts name in braces and that only the agent can give, such as the link to the privacy notice
// of Q01, and the WhatsApp template of each message that may go out with the 24-hour window closed
// (window.template_parts of the spec). It is versioned: each change is a new version
// (engine.agent_configuration_versions), and the processing reads the last one.

import { z } from 'zod';

/** Our own caps on a marker value and on the variables of a template. [propuesto] */
const MARKER_VALUE_MAX = 500;
const TEMPLATE_VARIABLES_MAX = 20;

/**
 * The markers the agent configures: the placeholders of the spec texts whose source is the agent's
 * configuration ({aviso_privacidad} in Q01, {enlace} and {enlace_seguro} for documents,
 * {canal_oficial_verificado} for payments).
 */
export const agentMarkerSchema = z.enum([
  'aviso_privacidad',
  'enlace',
  'enlace_seguro',
  'canal_oficial_verificado',
]);
export type AgentMarker = z.infer<typeof agentMarkerSchema>;

const markerValue = z.string().trim().min(1).max(MARKER_VALUE_MAX);

/**
 * The value of each marker the agent set. aviso_privacidad is required: without it Q01 cannot go out
 * (reply_not_sent) and no conversation can start (agent_configuration_missing). The others are absent
 * until the agent sets them. Strict, so that a marker the agent does not configure is refused.
 */
export const agentMarkersSchema = z.strictObject({
  aviso_privacidad: markerValue,
  enlace: markerValue.optional(),
  enlace_seguro: markerValue.optional(),
  canal_oficial_verificado: markerValue.optional(),
});
export type AgentMarkers = z.infer<typeof agentMarkersSchema>;

/** An approved WhatsApp template for one message: its name, its language and its variables in order. */
export const configuredTemplateSchema = z.object({
  name: z.string().regex(/^[a-z0-9_]+$/),
  language: z.string().regex(/^[a-z]{2,3}(?:_[A-Z]{2})?$/),
  /**
   * The markers of the part that fill the variables of the template, in their order, from any source:
   * E07 → ['folio_version'] comes from the verified offer, not from this configuration.
   */
  variables: z.array(z.string().min(1)).max(TEMPLATE_VARIABLES_MAX),
});
export type ConfiguredTemplate = z.infer<typeof configuredTemplateSchema>;

/**
 * The template of each part that may go out with the window closed, by the key of the part
 * (window.template_parts of the spec: E07 and E08 today), the same key as part_key of a notice.
 */
export const configuredTemplatesSchema = z.record(z.string().min(1), configuredTemplateSchema);
export type ConfiguredTemplates = z.infer<typeof configuredTemplatesSchema>;
