// Shared contract for original client documents stored privately in Supabase Storage.
import { z } from 'zod';

export const CLIENT_DOCUMENTS_BUCKET = 'client-documents';
export const MAX_DOCUMENT_BYTES = 20 * 1024 * 1024;
export const MAX_DOCUMENTS_PER_SAVE = 20;

export const DOCUMENT_KINDS = ['ine', 'domicilio', 'tarjeta', 'factura', 'poliza'] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

export const DOCUMENT_LABELS: Readonly<Record<DocumentKind, string>> = {
  ine: 'INE',
  domicilio: 'Comprobante de domicilio',
  tarjeta: 'Tarjeta de circulación',
  factura: 'Factura',
  poliza: 'Póliza',
};

export const ALLOWED_DOCUMENT_MIMES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'application/pdf',
] as const;
export type AllowedDocumentMime = (typeof ALLOWED_DOCUMENT_MIMES)[number];

export const MIME_TO_EXT: Readonly<Record<AllowedDocumentMime, string>> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'application/pdf': 'pdf',
};

const STORAGE_PATH_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:jpg|png|webp|heic|heif|pdf)$/u;

export function isDocumentKind(value: string): value is DocumentKind {
  for (const kind of DOCUMENT_KINDS) if (kind === value) return true;
  return false;
}

export function isAllowedDocumentMime(value: string): value is AllowedDocumentMime {
  for (const mime of ALLOWED_DOCUMENT_MIMES) if (mime === value) return true;
  return false;
}

export function isValidDocumentStoragePath(path: string, agentId: string): boolean {
  return path.startsWith(`${agentId}/`) && STORAGE_PATH_PATTERN.test(path);
}

/** Trim control characters and keep filenames bounded for storage and download headers. */
export function sanitizeDocumentName(raw: string): string {
  let out = '';
  for (const ch of raw) {
    const code = ch.charCodeAt(0);
    out += code < 32 || code === 127 || ch === '/' || ch === '\\' ? ' ' : ch;
  }
  const cleaned = out.replace(/\s+/gu, ' ').trim();
  return (cleaned === '' ? 'documento' : cleaned).slice(0, 200);
}

export const documentUploadRequestSchema = z.object({
  kind: z.enum(DOCUMENT_KINDS),
  name: z.string().min(1).max(300),
  mime: z.enum(ALLOWED_DOCUMENT_MIMES),
  size: z.number().int().min(1).max(MAX_DOCUMENT_BYTES),
});
export type DocumentUploadRequest = z.infer<typeof documentUploadRequestSchema>;

export const uploadedDocumentSchema = documentUploadRequestSchema.extend({
  path: z.string().regex(STORAGE_PATH_PATTERN),
});
export type UploadedDocument = z.infer<typeof uploadedDocumentSchema>;

export interface PreparedDocumentUpload {
  readonly path: string;
  readonly token: string;
}

/** URL on our own origin that verifies the session and redirects to a short-lived signed file URL. */
export function documentFileUrl(
  documentId: string,
  options?: { readonly download?: boolean; readonly agentId?: string | undefined },
): string {
  const params = new URLSearchParams();
  if (options?.download === true) params.set('download', '1');
  if (options?.agentId !== undefined) params.set('agentId', options.agentId);
  const query = params.toString();
  return `/api/clientes/documentos/${encodeURIComponent(documentId)}${query === '' ? '' : `?${query}`}`;
}

export function formatDocumentSize(bytes: number): string {
  if (bytes < 1024) return `${String(bytes)} B`;
  if (bytes < 1024 * 1024) return `${String(Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
