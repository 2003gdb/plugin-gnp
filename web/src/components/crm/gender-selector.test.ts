import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { GenderButtons } from './gender-buttons';
import { GenderSelector } from './gender-selector';

vi.mock('server-only', () => ({}));

const noop = (): void => undefined;

describe('GenderButtons and GenderSelector', () => {
  it('shows an assumed gender filled like a saved one, and only the saved one with a checkmark', () => {
    const suggested = renderToStaticMarkup(
      createElement(GenderButtons, { value: null, hint: 'femenino', onChange: noop }),
    );
    expect(suggested).toContain('aria-label="Mujer (asumido). Guardar"');
    expect(suggested).toContain('bg-pink-500');
    expect(suggested).not.toContain('border-dashed');
    expect(suggested).toContain('aria-label="Cambiar a Hombre"');
    expect(suggested).toContain('aria-pressed="true"');

    const confirmed = renderToStaticMarkup(
      createElement(GenderButtons, { value: 'masculino', hint: 'femenino', onChange: noop }),
    );
    expect(confirmed).toContain('aria-label="Hombre. Quitar"');
    expect(confirmed).toContain('aria-pressed="true"');
    expect(confirmed).not.toContain('border-dashed');
  });

  it('keeps legacy non-standard values unselected without suggesting an overwrite', () => {
    const html = renderToStaticMarkup(
      createElement(GenderSelector, {
        value: 'otro',
        firstNames: 'Daniela',
        curp: 'GOMA900215MDFRRN04',
        onChange: noop,
      }),
    );
    expect(html).not.toContain('aria-pressed="true"');
    expect(html).not.toContain('border-dashed');
    expect(html).not.toContain('Sugerencia:');
  });

  it('disables both controls and suppresses suggestions when read-only', () => {
    const html = renderToStaticMarkup(
      createElement(GenderSelector, {
        value: null,
        firstNames: 'Daniela',
        disabled: true,
        onChange: noop,
      }),
    );
    expect(html).not.toContain('border-dashed');
    expect(html.match(/disabled=""/gu)).toHaveLength(2);
  });
});
