import type { MetadataRoute } from "next";
export default function robots(): MetadataRoute.Robots { return { rules: { userAgent: "*", allow: ["/$", "/pelatihan", "/verify$", "/privasi"], disallow: ["/verify/", "/app", "/portal", "/korporat", "/api", "/absen"] } }; }
