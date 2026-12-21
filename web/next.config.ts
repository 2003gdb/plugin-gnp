import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Node loads ExcelJS for report parsing. Its unused S3 reader has an optional SDK.
  serverExternalPackages: ['exceljs'],
  // PostHog paths end in a slash (/r9x/e/); without this each analytics request gets a 308 first.
  skipTrailingSlashRedirect: true,
  // cacheComponents is off: almost every page reads the session cookie, so pages render per request.
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
  // The OCR files (~MBs) keep their names across tesseract.js updates, so a day, not "immutable".
  headers: () =>
    Promise.resolve([
      {
        source: '/ocr/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=86400' }],
      },
    ]),
};

export default nextConfig;
