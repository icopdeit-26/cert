import { NextResponse, type NextRequest } from "next/server";
import { configProblems } from "@/lib/setup";

const setupPage = (nonce: string) => `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>RTI CERT sedang disiapkan</title><link rel="icon" href="/icon.png"><style nonce="${nonce}">body{margin:0;min-height:100vh;display:grid;place-items:center;background:#fff;color:#0b1f3a;font:17px/1.6 system-ui,sans-serif}main{max-width:32rem;padding:2rem}img{height:56px;width:auto}h1{font-size:1.75rem;line-height:1.25;margin:2rem 0 .75rem;text-wrap:balance}a{color:#1b4b8a}</style></head><body><main><img src="/brand/rti-emblem.png" alt="RTI Institute"><h1>RTI CERT sedang disiapkan</h1><p>Pendaftaran pelatihan dan pemeriksaan sertifikat RTI Institute akan tersedia di alamat ini.</p><p>Untuk informasi program, kunjungi <a href="https://rtiinstitute.id">rtiinstitute.id</a>.</p></main></body></html>`;

export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const dev = process.env.NODE_ENV === "development";
  const https = process.env.APP_URL?.startsWith("https://");
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' ${dev ? "'unsafe-inline'" : `'nonce-${nonce}'`}`,
    "img-src 'self' data: blob:", "font-src 'self'", "connect-src 'self'", "frame-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'self'",
    ...(https ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", csp);
  const path = request.nextUrl.pathname;
  const closed = !["/api/health", "/api/ready"].includes(path) && configProblems().length > 0;
  const response = !closed ? NextResponse.next({ request: { headers } })
    : path.startsWith("/api/") ? NextResponse.json({ error: "Layanan sedang disiapkan." }, { status: 503 })
    : new NextResponse(setupPage(nonce), { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } });
  if (closed) { response.headers.set("Cache-Control", "no-store"); response.headers.set("Retry-After", "3600"); }
  response.headers.set("Content-Security-Policy", csp);
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "SAMEORIGIN");
  // Token verifikasi ada di alamat halaman, jadi alamat tidak boleh ikut terkirim ke situs lain.
  response.headers.set("Referrer-Policy", "same-origin");
  response.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
  response.headers.set("Cross-Origin-Opener-Policy", "same-origin");
  if (https) response.headers.set("Strict-Transport-Security", "max-age=31536000");
  return response;
}
export const config = { matcher: [{ source: "/((?!_next/static|_next/image|brand/|icon.png|manifest.webmanifest).*)" }] };
