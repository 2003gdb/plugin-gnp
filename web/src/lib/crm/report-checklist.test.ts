import { describe, expect, it } from 'vitest';
import type { QueueUploadRow } from './attention-queue-types';
import { reportChecklist } from './report-checklist';

function pendingSources(uploads: readonly QueueUploadRow[]): string[] {
  return reportChecklist(uploads, '2026-12-16').flatMap((group) =>
    group.reports.filter((report) => report.isDue).map((report) => report.sourceReport),
  );
}

describe('reportChecklist', () => {
  it('asks for the initial set from both insurers', () => {
    expect(
      reportChecklist([], '2026-12-16').map((group) => [
        group.label,
        group.reports.filter((report) => report.isDue).length,
      ]),
    ).toEqual([
      ['GNP', 4],
      ['Quálitas', 7],
    ]);
  });

  it('checks weekly collection and monthly reports on the Mexico calendar', () => {
    const weekly = { carrier: 'gnp', report_kind: 'pending_receipts' } as const;
    const monthly = { carrier: 'gnp', report_kind: 'paid_receipts' } as const;
    expect(
      pendingSources([
        { ...weekly, uploaded_at: '2026-12-10T05:59:00Z' },
        { ...monthly, uploaded_at: '2026-12-01T05:59:00Z' },
      ]),
    ).toEqual(expect.arrayContaining(['gnp_pendientes', 'gnp_pagadas']));
    const covered = pendingSources([
      { ...weekly, uploaded_at: '2026-12-10T06:00:00Z' },
      { ...monthly, uploaded_at: '2026-12-01T06:00:00Z' },
    ]);
    expect(covered).not.toContain('gnp_pendientes');
    expect(covered).not.toContain('gnp_pagadas');
  });

  it('recognizes distinct renewal sources without assuming ambiguous legacy coverage', () => {
    const renewal = {
      carrier: 'Quálitas',
      report_kind: 'renewals',
      uploaded_at: '2026-12-08T18:00:00Z',
    } as const;
    const pending = pendingSources([
      { ...renewal, source_report: null },
      { ...renewal, source_report: 'qualitas_por_vencer' },
    ]);
    expect(pending).not.toContain('qualitas_por_vencer');
    expect(pending).toEqual(
      expect.arrayContaining(['qualitas_renovadas', 'qualitas_no_renovadas']),
    );
  });
});
