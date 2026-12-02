import type { ClientDetail } from '@/lib/crm/clients-data';
export const CONTACT_A = '11111111-1111-4111-8111-111111111111';
export const CONTACT_B = '22222222-2222-4222-8222-222222222222';
export const STAMP = '2026-11-29T00:00:00.000Z';
export function testContact(id = CONTACT_A): ClientDetail {
  return {
    id,
    updated_at: STAMP,
    canEditCommercial: true,
    portfolio: null,
    name: 'Agenda sintética',
    wa_id: 'synthetic-contact',
    stage: 'nuevo',
    data: { codigo_postal: '01900', nombre: 'Nombre anterior', modelo: 'Texto ambiguo' },
    bot_paused: false,
    client_type: 'prospecto',
    lines: ['autos'],
    next_contact_on: null,
    policy_number: 'HISTORICAL-TEST',
    policy_start_on: '2026-01-01',
    coverage: 'Literal antiguo no confirmado',
    rfc: 'RFC-ANTERIOR',
    vin: 'SERIE-ANTERIOR',
    plates: 'PLACAS-ANTERIORES',
    messages: [],
    lastContact: null,
    links: { ids: [], message: null, mfa: false },
  };
}
