import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // ponytail: every route is session-gated and per-request, so there is no static
  // shell worth prerendering. Cache Components + Partial Prefetching would force a
  // `connection()` call in each of the 15 pages to opt out of prerender; off is
  // simpler and the app is never publicly cacheable. Turn them back on the day a
  // public marketing page or a cacheable catalog lands.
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
