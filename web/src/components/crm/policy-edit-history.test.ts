import { describe, expect, it, vi } from 'vitest';
import {
  createPolicyEditHistory,
  type PolicyEdit,
  type SavedPolicyEdit,
} from './policy-edit-history';

function fixture() {
  const target = { entity: 'policy' as const, id: 'p1', updatedAt: 'original' };
  const date = { target, field: 'end_on', raw: '' };
  const values = new Map([
    ['end_on', '2027-11-17'],
    ['insurer', 'GNP'],
  ]);
  const io = {
    read: ({ field }: PolicyEdit) => values.get(field),
    write: vi.fn(({ field, raw }: PolicyEdit) => {
      values.set(field, raw);
      return Promise.resolve({ ok: true } as const);
    }),
  };
  return { date, values, io, history: createPolicyEditHistory() };
}

describe('saved policy edits', () => {
  it('restores a deleted date and works back through successive edits', async () => {
    const { date, values, io, history } = fixture();
    const shown = vi.fn();
    await history.save(date, io, shown);
    await history.save({ ...date, raw: '2028-11-17' }, io, shown);
    const restored = vi.fn();
    await history.undo(io, restored);
    expect(values.get('end_on')).toBe('');
    await history.undo(io, restored);
    expect(values.get('end_on')).toBe('2027-11-17');
    expect(shown).toHaveBeenCalledTimes(2);
    expect(restored).toHaveBeenCalledTimes(2);
    expect(history.canUndo()).toBe(false);
  });

  it('queues a shortcut pressed before the save finishes', async () => {
    const { date, values, io, history } = fixture();
    const saved = history.save(date, io, vi.fn());
    expect(history.canUndo()).toBe(true);
    const restored = history.undo(io, vi.fn());
    await Promise.all([saved, restored]);
    expect(io.write.mock.calls.map(([edit]) => edit.raw)).toEqual(['', '2027-11-17']);
    expect(values.get('end_on')).toBe('2027-11-17');
  });

  it('binds each notice to its own change', async () => {
    const { date, io, history } = fixture();
    const shown = vi.fn<(change: SavedPolicyEdit) => void>();
    await history.save(date, io, shown);
    await history.save({ ...date, field: 'insurer', raw: 'Quálitas' }, io, shown);
    const restore = vi.fn();
    await history.undo(io, restore, shown.mock.calls[0]?.[0]);
    expect(restore).not.toHaveBeenCalled();
    await history.undo(io, restore, shown.mock.calls[1]?.[0]);
    expect(restore).toHaveBeenCalledOnce();
  });

  it('does not overwrite a value changed outside the history', async () => {
    const { date, values, io, history } = fixture();
    await history.save(date, io, vi.fn());
    values.set('end_on', '2029-11-17');
    expect(await history.undo(io, vi.fn())).toMatchObject({ ok: false });
    expect(io.write).toHaveBeenCalledOnce();
  });

  it('only offers undo for an actual, successful edit', async () => {
    const { date, io, history } = fixture();
    const shown = vi.fn();
    await history.save({ ...date, raw: '2027-11-17' }, io, shown);
    expect(io.write).not.toHaveBeenCalled();
    await history.save(
      date,
      { ...io, write: () => Promise.resolve({ ok: false, error: 'Conflicto' }) },
      shown,
    );
    expect(shown).not.toHaveBeenCalled();
    expect(history.canUndo()).toBe(false);
  });
});
