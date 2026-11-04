import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  // node-ical (and its rrule/luxon deps) is a CJS package that breaks when
  // bundled by Turbopack ("s.BigInt is not a function"). Keep it external so
  // it's required from node_modules at runtime instead of being bundled.
  serverExternalPackages: ["node-ical", "@sparticuz/chromium", "playwright-core"],
  outputFileTracingIncludes: {
    "/api/internal/jarvis/process": ["./node_modules/@sparticuz/chromium/**/*", "./node_modules/playwright-core/**/*"],
    "/api/internal/jarvis/health": ["./node_modules/@sparticuz/chromium/**/*", "./node_modules/playwright-core/**/*"],
  },

  // Keep Turbopack scoped to this project so it doesn't crawl parent dirs.
  turbopack: {
    root: path.join(__dirname),
  },

  webpack: (config) => {
    config.watchOptions = {
      poll: 3000,
      aggregateTimeout: 300,
      ignored: /node_modules/,
    };
    return config;
  },
};

export default nextConfig;
