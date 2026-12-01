// The synchronous legacy chat is retired. No contact, message, deletion or provider side effect.
const retired = (): Response =>
  Response.json(
    {
      error:
        'La prueba anterior está retirada. Consulta los expedientes para revisar el asistente.',
    },
    { status: 410, headers: { 'Cache-Control': 'no-store' } },
  );

export function GET(): Response {
  return retired();
}

export function POST(): Response {
  return retired();
}
