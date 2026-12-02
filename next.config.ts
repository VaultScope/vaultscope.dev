import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Export the website as static files in ./out for Cloudflare Workers Assets.
  output: "export",
  trailingSlash: true
};

export default nextConfig;
