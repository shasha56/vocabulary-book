import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Allow the Tailscale host used to access the dev server from a phone.
  allowedDevOrigins: ["shaila.tail05528f.ts.net"],
  reactCompiler: true,
};

export default nextConfig;
