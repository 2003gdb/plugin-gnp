import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // cacheComponents is off: almost every page reads the session cookie, so pages render per request.
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
};

export default nextConfig;
