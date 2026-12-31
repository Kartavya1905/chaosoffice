import type { NextConfig } from "next";

// Cache Components is left off on purpose: every simulation view is live,
// per-session data, so there is nothing worth caching at the framework level.
const nextConfig: NextConfig = {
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
