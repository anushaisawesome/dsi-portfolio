import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // the full-song YouTube tier (ported from LinerNotes) uses Node-only packages; jsdom breaks bundling
  // the console's sounds, music and graphics rarely change: let browsers keep them for a week
  async headers() {
    const keep = [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=2592000" }];
    return ["music", "sounds", "dsi-ui", "twilight-dsi", "boot", "fonts", "camera", "pictochat", "flipnote", "carts", "album"].map((d) => ({
      source: `/${d}/:path*`,
      headers: keep,
    }));
  },
  serverExternalPackages: ["youtubei.js", "googlevideo", "bgutils-js", "jsdom"],
  partialPrefetching: true,
};

export default nextConfig;
