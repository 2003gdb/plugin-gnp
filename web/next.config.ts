import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // exceljs is a Node-only library, keep it out of the bundle.
  serverExternalPackages: ["exceljs"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
