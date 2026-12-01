import { describe, expect, it } from 'vitest';
import { createContactEditor } from './contact-editor';
import { STAMP } from './test-contact';
const NEXT = '2026-11-29T00:00:01.000Z';
describe('CRM-01 · administrative autosave concurrency', () => {
  it('serializes different fields and uses the server stamp returned by the preceding save', async () => {
    const calls: string[] = [];
    let release!: () => void;
    const gate = new Promise<void>((done) => {
      release = done;
    });
    const editor = createContactEditor(STAMP, async (input) => {
      calls.push(input.expectedUpdatedAt);
      if (calls.length === 1) await gate;
      return { ok: true, updatedAt: NEXT };
    });
    const a = editor.save({ field: 'name', value: 'Alias' });
    const b = editor.save({ field: 'lines', value: ['vida'] });
    await Promise.resolve();
    expect(calls).toEqual([STAMP]);
    release();
    await Promise.all([a, b]);
    expect(calls).toEqual([STAMP, NEXT]);
  });
  it('a conflict blocks queued writes rather than replaying a draft over a newer contact', async () => {
    let calls = 0;
    const editor = createContactEditor(STAMP, () => {
      calls++;
      return Promise.resolve({ ok: false, code: 'conflict', error: 'Contacto cambiado' });
    });
    const results = await Promise.all([
      editor.save({ field: 'name', value: 'Borrador' }),
      editor.save({ field: 'clientType', value: 'cliente' }),
    ]);
    expect(results.every((result) => !result.ok)).toBe(true);
    expect(calls).toBe(1);
  });
  it('network uncertainty requires a reload, whereas a corrected validation failure may be saved', async () => {
    let calls = 0;
    const editor = createContactEditor(STAMP, () => {
      calls++;
      return Promise.reject(new Error('connection lost'));
    });
    expect(await editor.save({ field: 'name', value: 'Alias' })).toMatchObject({
      ok: false,
      code: 'uncertain',
    });
    await editor.save({ field: 'name', value: 'Alias' });
    expect(calls).toBe(1);
    let validations = 0;
    const editable = createContactEditor(STAMP, () =>
      Promise.resolve(
        ++validations === 1
          ? { ok: false, code: 'invalid', error: 'Fecha inválida' }
          : { ok: true, updatedAt: NEXT },
      ),
    );
    await editable.save({ field: 'nextContactOn', value: 'not-a-date' });
    expect(await editable.save({ field: 'nextContactOn', value: '2026-12-01' })).toEqual({
      ok: true,
      updatedAt: NEXT,
    });
  });
});
