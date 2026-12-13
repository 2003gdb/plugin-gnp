import { describe, expect, it } from 'vitest';
import {
  documentFileUrl,
  documentUploadRequestSchema,
  formatDocumentSize,
  isValidDocumentStoragePath,
  MAX_DOCUMENT_BYTES,
  sanitizeDocumentName,
  uploadedDocumentSchema,
} from './client-documents';

const AGENT = '20000000-0000-4000-8000-000000000001';
const FILE_ID = '20000000-0000-4000-8000-000000000002';

describe('client-documents', () => {
  it('validates storage paths strictly under the owning agent folder', () => {
    expect(isValidDocumentStoragePath(`${AGENT}/${FILE_ID}.jpg`, AGENT)).toBe(true);
    expect(isValidDocumentStoragePath(`${AGENT}/${FILE_ID}.pdf`, AGENT)).toBe(true);
    expect(isValidDocumentStoragePath(`${FILE_ID}/${FILE_ID}.jpg`, AGENT)).toBe(false);
    expect(isValidDocumentStoragePath(`${AGENT}/../${FILE_ID}.jpg`, AGENT)).toBe(false);
    expect(isValidDocumentStoragePath(`${AGENT}/${FILE_ID}.exe`, AGENT)).toBe(false);
  });

  it('sanitizes filenames and builds private view/download URLs', () => {
    expect(sanitizeDocumentName('  /ine\ncliente.jpg  ')).toBe('ine cliente.jpg');
    expect(sanitizeDocumentName('   ')).toBe('documento');
    expect(documentFileUrl(FILE_ID)).toBe(`/api/clientes/documentos/${FILE_ID}`);
    expect(documentFileUrl(FILE_ID, { download: true })).toBe(
      `/api/clientes/documentos/${FILE_ID}?download=1`,
    );
    expect(documentFileUrl(FILE_ID, { download: true, agentId: AGENT })).toBe(
      `/api/clientes/documentos/${FILE_ID}?download=1&agentId=${AGENT}`,
    );
  });

  it('formats sizes and enforces upload limits in schemas', () => {
    expect(formatDocumentSize(800)).toBe('800 B');
    expect(formatDocumentSize(15_360)).toBe('15 KB');
    expect(formatDocumentSize(2.5 * 1024 * 1024)).toBe('2.5 MB');

    const valid = {
      kind: 'tarjeta',
      name: 'tarjeta.jpg',
      mime: 'image/jpeg',
      size: 1024,
    };
    expect(documentUploadRequestSchema.safeParse(valid).success).toBe(true);
    expect(documentUploadRequestSchema.safeParse({ ...valid, size: 0 }).success).toBe(false);
    expect(
      documentUploadRequestSchema.safeParse({ ...valid, size: MAX_DOCUMENT_BYTES + 1 }).success,
    ).toBe(false);
    expect(documentUploadRequestSchema.safeParse({ ...valid, mime: 'text/plain' }).success).toBe(
      false,
    );
    expect(
      uploadedDocumentSchema.safeParse({ ...valid, path: `${AGENT}/${FILE_ID}.jpg` }).success,
    ).toBe(true);
  });
});
