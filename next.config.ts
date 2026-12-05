import type { NextConfig } from "next";

// Browser memanggil /v1/... pada origin yang sama; Next mem-proxy ke backend.
// Ini membuat cookie sesi HttpOnly tetap same-origin tanpa CORS.
const backend = process.env.BACKEND_URL;

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  images: { qualities: [75, 90] },
  async rewrites() {
    if (!backend) return [];
    return [{ source: "/v1/:path*", destination: backend + "/v1/:path*" }];
  },
};

export default nextConfig;
