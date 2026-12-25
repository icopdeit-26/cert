import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["pdfkit", "pg", "nodemailer"],
  // Aset PDF dibaca lewat fs saat runtime, jadi harus ikut dilacak ke hasil build.
  outputFileTracingIncludes: { "/**": ["./assets/**"] },
  experimental: { serverActions: { bodySizeLimit: "9mb" } },
};

export default nextConfig;
