import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ContactPanels } from './contact-panels';

describe('CRM-01 · tab changes retain the editor subtree instead of removing it', () => {
  it.each(['datos', 'cotizacion', 'conversacion', 'expedientes'] as const)(
    'keeps draft, conflict and case receipt in the tree while only %s is active',
    (active) => {
      const html = renderToStaticMarkup(
        createElement(ContactPanels, {
          active,
          data: createElement(
            'div',
            null,
            createElement('input', { value: 'Borrador de otra revisión', readOnly: true }),
            createElement('p', { role: 'alert' }, 'Conflicto CAS confirmado'),
          ),
          quote: createElement('p', null, 'Cartera completa'),
          conversation: createElement('p', null, 'Historial anterior separado'),
          cases: createElement('p', null, 'Solicitud pendiente del motor'),
        }),
      );
      expect(html).toContain('Borrador de otra revisión');
      expect(html).toContain('Conflicto CAS confirmado');
      expect(html).toContain('Solicitud pendiente del motor');
      expect(html).toContain(`data-contact-panel="${active}">`);
      expect(html.match(/hidden="" inert=""/g)).toHaveLength(3);
    },
  );
});
