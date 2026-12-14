import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // the full-song YouTube tier (ported from LinerNotes) uses Node-only packages; jsdom breaks bundling
  serverExternalPackages: ["youtubei.js", "googlevideo", "bgutils-js", "jsdom"],
  partialPrefetching: true,
};

export default nextConfig;
