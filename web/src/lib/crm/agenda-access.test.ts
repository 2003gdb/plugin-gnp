import { describe, expect, it } from 'vitest';
import { portalIdentity } from '@/lib/engine-portal/identity';
import { authorizeAgendaRead } from './agenda-access';
const AGENT = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
describe('CRM-01 · private agenda requires verified MFA owner of the same tenant', () => {
  it.each(['aal1', 'unknown', ''])(
    'denies customer reads with %s even when the agent profile exists',
    (aal) => {
      const verified = portalIdentity({ aal, tenant_id: AGENT, app_role: 'agent_owner' });
      expect(authorizeAgendaRead(AGENT, verified)).toEqual({ ok: false, error: 'mfa' });
    },
  );
  it('does not equate inbox access with ownership of the historical agenda', () => {
    expect(
      authorizeAgendaRead(
        AGENT,
        portalIdentity({ aal: 'aal2', tenant_id: AGENT, app_role: 'inbox_operator' }),
      ),
    ).toEqual({ ok: false, error: 'forbidden' });
  });
  it('denies a mismatched tenant and a missing public agent, but admits the exact MFA owner', () => {
    const session = portalIdentity({ aal: 'aal2', tenant_id: AGENT, app_role: 'agent_owner' });
    expect(authorizeAgendaRead(OTHER, session)).toEqual({ ok: false, error: 'forbidden' });
    expect(authorizeAgendaRead(null, session)).toEqual({ ok: false, error: 'session' });
    expect(authorizeAgendaRead(AGENT, session)).toEqual({ ok: true, value: AGENT });
  });
});
