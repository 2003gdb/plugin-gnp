import { describe, expect, it } from 'vitest';
import { portalIdentity } from './identity';
import { TENANT } from './test-support/fixture';
import { parseEnginePortal } from '@/platform/config/engine-portal';

describe('CRM-01 · authenticated portal boundary', () => {
  it('requires aal2 and hook tenant/role claims; profile login alone is not enough', () => {
    expect(portalIdentity({ aal: 'aal1', tenant_id: TENANT, app_role: 'agent_owner' })).toEqual({
      ok: false,
      error: 'mfa',
    });
    expect(portalIdentity({ aal: 'aal2', app_role: 'agent_owner' })).toEqual({
      ok: false,
      error: 'forbidden',
    });
    expect(portalIdentity({ aal: 'aal2', tenant_id: TENANT, app_role: 'agent_owner' })).toEqual({
      ok: true,
      value: { tenantId: TENANT, role: 'agent_owner' },
    });
    expect(portalIdentity({ aal: 'aal2', tenant_id: TENANT, app_role: 'invented_admin' })).toEqual({
      ok: false,
      error: 'forbidden',
    });
  });

  it('requires a backend origin with HTTPS, except explicit loopback for local testing', () => {
    expect(parseEnginePortal({ backendUrl: 'http://127.0.0.1:4300' }).backendUrl).toBe(
      'http://127.0.0.1:4300',
    );
    for (const backendUrl of [
      'http://backend.example.com',
      'https://u:password@backend.example.com',
      'https://backend.example.com?secret=value',
      'https://backend.example.com/other',
    ])
      expect(() => parseEnginePortal({ backendUrl })).toThrow();
    expect(parseEnginePortal({})).toEqual({ backendUrl: undefined, bypassSecret: undefined });
  });
});
