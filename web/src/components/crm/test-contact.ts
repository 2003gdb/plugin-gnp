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
    client_type: 'prospecto',
    lines: ['autos'],
    next_contact_on: null,
    links: { ids: [], message: null, mfa: false },
  };
}
