import { describe, expect, it } from 'vitest';
import { parseCarrierFile } from './parse.ts';

const PENDING_CSV = [
  'No. de Póliza,Ramo,Nombre de cliente,No. de recibo/ Folio,Estatus del recibo,Monto,Periodo desde,Periodo hasta,Conducto,Tipo de recibo',
  '40000000000002,Autos,CLIENTE DEMO UNO,001000000001,Pendiente exigible,"$2,345.67 MXN",05 - 03 - 2026,05 - 04 - 2026,Intermediario,Subsecuente',
].join('\r\n');

describe('parseCarrierFile', () => {
  it('recognizes a GNP pending-receipts CSV and fills the registry-derived labels', async () => {
    const result = await parseCarrierFile(PENDING_CSV);
    expect(result).toMatchObject({
      carrier: 'gnp',
      insurerLabel: 'GNP',
      reportKind: 'pending_receipts',
      sourceReport: 'gnp_pendientes',
      detectionMode: 'exact',
    });
    expect(result.policyCancellations).toEqual([]);
    expect(result.receipts[0]?.extra).toEqual({});
  });

  it('leaves an unrelated CSV unrecognized with no carrier, report or label', async () => {
    const result = await parseCarrierFile('ID,Title,Notes\r\n1,Hello,World');
    expect(result).toMatchObject({
      carrier: null,
      reportKind: null,
      sourceReport: null,
      insurerLabel: null,
      detectionMode: 'unrecognized',
    });
    expect(result.receipts).toEqual([]);
  });

  it('picks the reader from content: a CSV named .xlsx is still read as CSV', async () => {
    const bytes = new TextEncoder().encode(PENDING_CSV);
    const result = await parseCarrierFile(bytes, { fileName: 'engañoso.xlsx' });
    expect(result.reportKind).toBe('pending_receipts');
  });

  it('flags unreadable legacy .xls (OLE2) content with a clear file error', async () => {
    const ole2 = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0]);
    const result = await parseCarrierFile(ole2, { fileName: 'reporte.csv' });
    expect(result.fileError).toBe('xls_unreadable');
    expect(result.carrier).toBeNull();
    expect(result.fileSha256).toMatch(/^[0-9a-f]{64}$/u);
  });
});
