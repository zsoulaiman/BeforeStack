import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  transpilePackages: [
    "@presales/ui",
    "@presales/domain",
    "@presales/db",
    "@presales/auth",
    "@presales/ai",
    "@presales/storage",
    "@presales/schemas",
  ],
  experimental: {
    serverActions: {
      bodySizeLimit: "10mb",
    },
  },
};

export default nextConfig;
