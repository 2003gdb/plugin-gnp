import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CaseList } from './case-list';
import { loadCaseFile } from '@/lib/engine-portal/case-file';
import { CONVERSATION, TENANT, fakePortal } from '@/lib/engine-portal/test-support/fixture';

describe('CRM-01 · case identity remains unique for UUIDv7 siblings with the same phone', () => {
  it('shows full distinct identifiers without borrowing a name or relying on the time prefix', async () => {
    const file = await loadCaseFile(fakePortal().client, {
      tenantId: TENANT,
      conversationId: CONVERSATION,
    });
    if (!file.ok) throw new Error('case fixture missing');
    const other = '0193b2c4-0000-7000-8000-000000008099';
    const html = renderToStaticMarkup(
      createElement(CaseList, {
        result: {
          ok: true,
          value: [file.value.status, { ...file.value.status, conversation_id: other }],
        },
      }),
    );
    expect(html).toContain(`Caso ${CONVERSATION}`);
    expect(html).toContain(`Caso ${other}`);
    expect(html).toContain(`href="/clientes/casos/${CONVERSATION}"`);
    expect(html).toContain(`href="/clientes/casos/${other}"`);
    expect(html.match(/class="break-all font-medium"/g)).toHaveLength(2);
  });
});
