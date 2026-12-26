import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Going back to a page within 30 seconds shows it at once instead of
    // loading it again. Syncs and edits call router.refresh(), which clears it.
    staleTimes: { dynamic: 30 },
  },
};

export default nextConfig;
