import { describe, expect, it } from 'vitest';
import { saveContactMetadata } from './metadata';
import type { MetadataIdentity, MetadataPorts, MetadataStored, MetadataWrite } from './metadata';
const OWNER = '10000000-0000-4000-8000-000000000001';
const CONTACT = '10000000-0000-4000-8000-000000000002';
const OTHER = '10000000-0000-4000-8000-000000000003';
const V1 = '2026-11-29T12:00:00.123456+00:00';
const V2 = '2026-11-29T12:01:00.123456+00:00';
function fixture() {
  let identity: MetadataIdentity | null = { tenantId: OWNER, agentId: OWNER, role: 'agent_owner' };
  const row = { name: 'Anterior', client_type: 'prospecto', updated_at: V1 };
  const writes: MetadataWrite[] = [];
  const ports: MetadataPorts = {
    identity: () => Promise.resolve(identity),
    compareAndSave: (write): Promise<MetadataStored> => {
      writes.push(write);
      if (write.contactId !== CONTACT || write.tenantId !== OWNER)
        return Promise.resolve({ status: 'missing' });
      if (write.expectedUpdatedAt !== row.updated_at)
        return Promise.resolve({ status: 'conflict' });
      Object.assign(row, write.patch, { updated_at: V2 });
      return Promise.resolve({ status: 'saved', updatedAt: V2 });
    },
  };
  return {
    ports,
    row,
    writes,
    identify: (value: MetadataIdentity | null) => {
      identity = value;
    },
  };
}
const edit = (field = 'name', value: unknown = 'Alias agenda') => ({
  field,
  value,
  expectedUpdatedAt: V1,
});
describe('metadata writes retain their authority and revision', () => {
  it('writes only allowed directory metadata under the verified owner and returns the new revision', async () => {
    const f = fixture();
    expect(await saveContactMetadata(CONTACT, edit(), f.ports)).toEqual({
      ok: true,
      updatedAt: V2,
    });
    expect(f.writes).toEqual([
      {
        contactId: CONTACT,
        tenantId: OWNER,
        expectedUpdatedAt: V1,
        patch: { name: 'Alias agenda' },
      },
    ]);
    expect(f.row).toEqual({ name: 'Alias agenda', client_type: 'prospecto', updated_at: V2 });
  });
  it('rejects the old writable fact and bot fields before resolving identity or writing', async () => {
    const f = fixture();
    let calls = 0;
    const ports = {
      ...f.ports,
      identity: () => {
        calls++;
        return Promise.resolve(null);
      },
    };
    for (const field of ['rfc', 'stage', 'coverage', 'vin', 'botPaused', 'data']) {
      expect(await saveContactMetadata(CONTACT, edit(field), ports)).toMatchObject({
        ok: false,
        code: 'invalid',
      });
    }
    expect(calls).toBe(0);
    expect(f.writes).toEqual([]);
  });
  it('requires the verified MFA session supplied by the session boundary', async () => {
    const f = fixture();
    f.identify(null);
    expect(await saveContactMetadata(CONTACT, edit(), f.ports)).toMatchObject({
      ok: false,
      code: 'session',
    });
    expect(f.writes).toEqual([]);
  });
  it.each([
    { tenantId: OWNER, agentId: OWNER, role: 'inbox_operator' },
    { tenantId: OTHER, agentId: OWNER, role: 'agent_owner' },
  ])('does not widen directory access for role or owner mismatch', async (identity) => {
    const f = fixture();
    f.identify(identity);
    expect(await saveContactMetadata(CONTACT, edit(), f.ports)).toMatchObject({
      ok: false,
      code: 'forbidden',
    });
    expect(f.writes).toEqual([]);
  });
  it('does not overwrite the winning edit when two clients save the same revision', async () => {
    const f = fixture();
    expect(await saveContactMetadata(CONTACT, edit('name', 'Primero'), f.ports)).toMatchObject({
      ok: true,
    });
    expect(await saveContactMetadata(CONTACT, edit('name', 'Segundo'), f.ports)).toMatchObject({
      ok: false,
      code: 'conflict',
    });
    expect(f.row.name).toBe('Primero');
    expect(f.row.updated_at).toBe(V2);
  });
  it('does not reveal a missing or unowned contact through the write response', async () => {
    const f = fixture();
    expect(await saveContactMetadata(OTHER, edit(), f.ports)).toMatchObject({
      ok: false,
      code: 'missing',
    });
    expect(f.row.name).toBe('Anterior');
  });
  it('returns an availability failure without claiming the save succeeded', async () => {
    const f = fixture();
    expect(
      await saveContactMetadata(CONTACT, edit(), {
        ...f.ports,
        compareAndSave: () => Promise.resolve({ status: 'unavailable' }),
      }),
    ).toMatchObject({ ok: false, code: 'unavailable' });
    expect(f.row.name).toBe('Anterior');
  });
});
