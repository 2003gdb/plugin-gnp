import { describe, expect, it } from 'vitest';
import { selectUploadScope, type UploadMeta } from './attention-upload-scope';

const upload = (id: string, source_report: string | null, uploaded_at: string): UploadMeta => ({
  id,
  carrier: 'gnp',
  report_kind: 'pending_receipts',
  source_report,
  uploaded_at,
});

describe('selectUploadScope', () => {
  it('keeps only the latest pending snapshot', () => {
    const scope = selectUploadScope(
      [
        upload('old', 'gnp_pendientes', '2026-12-08T22:33:47Z'),
        upload('new', 'gnp_pendientes', '2026-12-14T22:09:56Z'),
      ],
      '2026-12-15',
    );
    expect(scope.receiptUploadIds).toEqual(['new']);
  });

  it('uses the cutoff instead of upload order for dated snapshots', () => {
    const scope = selectUploadScope([
      { ...upload('recent', 'gnp_pendientes', '2026-12-13T22:33:47Z'), source_as_of: '2026-12-12' },
      { ...upload('stale', 'gnp_pendientes', '2026-12-14T22:09:56Z'), source_as_of: '2026-12-01' },
    ], '2026-12-15');
    expect(scope.receiptUploadIds).toEqual(['recent']);
  });

  // Real case, policy 761604727: the 8 Dec pending report was imported before uploads recorded
  // their source report (null); the 14 Dec one says "gnp_pendientes". They are the same report, so
  // the old one is superseded. Otherwise a receipt paid since stays "pending" for good.
  it('supersedes a pending snapshot saved without a source report by a later tagged one', () => {
    const scope = selectUploadScope(
      [
        upload('legacy', null, '2026-12-08T22:33:47Z'),
        upload('new', 'gnp_pendientes', '2026-12-14T22:09:56Z'),
      ],
      '2026-12-15',
    );
    expect(scope.receiptUploadIds).toEqual(['new']);
  });

  it('keeps a legacy snapshot when nothing newer replaces it', () => {
    const scope = selectUploadScope([upload('legacy', null, '2026-12-08T22:33:47Z')], '2026-12-15');
    expect(scope.receiptUploadIds).toEqual(['legacy']);
  });

  it('does not let another carrier supersede it', () => {
    const scope = selectUploadScope(
      [
        upload('gnp-legacy', null, '2026-12-08T22:33:47Z'),
        {
          ...upload('q-new', 'qualitas_pendientes', '2026-12-14T22:00:00Z'),
          carrier: 'qualitas',
        },
      ],
      '2026-12-15',
    );
    expect([...scope.receiptUploadIds].sort()).toEqual(['gnp-legacy', 'q-new']);
  });

  it('keeps separate source reports of the same kind side by side', () => {
    const scope = selectUploadScope(
      [
        upload('a', 'report_a', '2026-12-10T10:00:00Z'),
        upload('b', 'report_b', '2026-12-11T10:00:00Z'),
      ],
      '2026-12-15',
    );
    expect([...scope.receiptUploadIds].sort()).toEqual(['a', 'b']);
  });

  // Superseded pending snapshots are read only to see which receipts left the report.
  it('lists the superseded pending snapshots inside the event window', () => {
    const scope = selectUploadScope(
      [
        upload('legacy', null, '2026-12-08T22:33:47Z'),
        upload('new', 'gnp_pendientes', '2026-12-14T22:09:56Z'),
        upload('ancient', 'gnp_pendientes', '2026-06-01T00:00:00Z'),
      ],
      '2026-12-15',
    );
    expect(scope.receiptUploadIds).toEqual(['new']);
    expect(scope.supersededPendingUploadIds).toEqual(['legacy']);
  });

  it('has none when only one snapshot exists', () => {
    const scope = selectUploadScope(
      [upload('a', 'gnp_pendientes', '2026-12-14T00:00:00Z')],
      '2026-12-15',
    );
    expect(scope.supersededPendingUploadIds).toEqual([]);
  });
});
