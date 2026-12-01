import { describe, expect, it } from 'vitest';
import { activateDrawer } from './drawer-focus';
describe('CRM-01 · native modal focus lifecycle', () => {
  it('opens a real modal surface once and closes it before restoring the previous focus', () => {
    const events: string[] = [];
    const dialog = {
      open: false,
      showModal() {
        events.push('showModal');
        this.open = true;
      },
      close() {
        events.push('close');
        this.open = false;
      },
    };
    const cleanup = activateDrawer(dialog, () => {
      events.push('return-focus');
    });
    expect(dialog.open).toBe(true);
    expect(events).toEqual(['showModal']);
    cleanup();
    expect(dialog.open).toBe(false);
    expect(events).toEqual(['showModal', 'close', 'return-focus']);
  });
  it('does not reopen an already modal surface and restores focus if it was closed by the browser', () => {
    const events: string[] = [];
    const dialog = {
      open: true,
      showModal() {
        events.push('unexpected');
      },
      close() {
        events.push('unexpected-close');
      },
    };
    const cleanup = activateDrawer(dialog, () => {
      events.push('return-focus');
    });
    dialog.open = false;
    cleanup();
    expect(events).toEqual(['return-focus']);
  });
});
