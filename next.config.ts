import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Export the one-page site as static HTML/CSS/JS for Cloudflare Pages.
  output: "export",
  // Keep the output simple and make route URLs directory-based if routes are added later.
  trailingSlash: true
};

export default nextConfig;
