// A synchronous external reply cannot stand in for the engine queue and outbox.
// Explicit retirement: no authentication lookup, customer storage, bot or provider fallback.
export function POST(): Response {
  return Response.json(
    { error: 'El puente de respuestas de Jotform está retirado.' },
    { status: 410, headers: { 'Cache-Control': 'no-store' } },
  );
}
