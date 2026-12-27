import { NextResponse, type NextRequest } from "next/server";
import { configProblems } from "@/lib/setup";

// Halaman kesiapan tetap statis dan tidak membuka rute atau form saat konfigurasi belum lengkap.
const setupPage = (nonce: string) => `<!doctype html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>RTI CERT sedang disiapkan</title><link rel="icon" href="/icon.png">
<style nonce="${nonce}">
:root{color-scheme:light;--navy:#102b45;--blue:#1a517f;--muted:#526376;--line:#d9e2e9}*{box-sizing:border-box}body{margin:0;min-height:100vh;min-height:100dvh;display:flex;flex-direction:column;background:#fff;color:var(--navy);font:16px/1.65 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}a{color:inherit}a:focus-visible{outline:3px solid #1a517f;outline-offset:4px;border-radius:3px}.wrap{width:min(100% - 3rem,75rem);margin-inline:auto}header{border-bottom:1px solid var(--line);padding-block:1rem}.header-inner{display:flex;align-items:center;justify-content:space-between;gap:1rem;flex-wrap:wrap}.brand{display:inline-flex;align-items:center;gap:.75rem;text-decoration:none;line-height:1.2}.brand img{width:34px;height:auto}.brand strong{font-size:1.15rem;font-weight:800;letter-spacing:-.03em}.brand small{display:block;color:var(--muted);font-size:.75rem;margin-top:.2rem}.header-link{font-size:.875rem;font-weight:650;text-underline-offset:4px}
main{flex:1;display:flex;align-items:center;padding-block:clamp(2.8rem,7vw,6rem);background:linear-gradient(110deg,#f8f7f3,#f2f6f8)}.hero{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,.95fr);gap:clamp(2rem,6vw,5rem);align-items:center}.copy{min-width:0}.kicker{margin:0 0 .8rem;color:#a54008;letter-spacing:.075em;text-transform:uppercase;font-size:.8rem;font-weight:750}h1{font-size:clamp(2.5rem,4.8vw,4.25rem);line-height:1.09;letter-spacing:-.055em;margin:0;max-width:12em;text-wrap:balance}h1 span{color:var(--blue)}.lead{max-width:32rem;font-size:clamp(1rem,1.5vw,1.17rem);line-height:1.7;color:var(--muted);margin:1.4rem 0 1.75rem}.actions{display:flex;gap:.75rem;flex-wrap:wrap}.button{min-height:48px;display:inline-flex;align-items:center;justify-content:center;padding:.65rem 1.15rem;border:1px solid var(--navy);border-radius:.65rem;background:var(--navy);color:white;font-size:.95rem;font-weight:650;text-decoration:none;text-align:center}.button:hover{background:var(--blue)}.button.secondary{background:transparent;color:var(--navy);border-color:#b7c5d1}.button.secondary:hover{background:#fff}.visual{position:relative;isolation:isolate;margin-right:.7rem}.visual:before{content:"";position:absolute;z-index:-1;inset:.8rem -.7rem -.7rem .8rem;border-radius:5% 24% 5% 16%;background:#e1ad51}.visual img{display:block;width:100%;height:auto;aspect-ratio:4/3;object-fit:cover;border-radius:5% 24% 5% 16%;background:#e3e9ed}.status{margin:1.6rem 0 0;max-width:31rem;border-left:3px solid #c1761e;padding:.25rem .9rem;color:var(--muted);font-size:.9rem}footer{background:var(--navy);color:#fff;padding-block:1.5rem;font-size:.85rem}.footer-inner{display:flex;justify-content:space-between;gap:.75rem 1.5rem;flex-wrap:wrap;align-items:center}footer a{color:white;text-underline-offset:4px}footer a:focus-visible{outline-color:#f6bd62}
@media(max-width:767px){.wrap{width:min(100% - 2.25rem,75rem)}header{padding-block:.85rem}.hero{grid-template-columns:1fr;gap:2rem}h1{font-size:clamp(2.15rem,9vw,3rem)}.visual img{aspect-ratio:16/10}.actions .button{flex:1 1 auto}main{padding-block:2.75rem 3.5rem}}@media(prefers-reduced-motion:reduce){*{scroll-behavior:auto}}
</style></head>
<body><header><div class="wrap header-inner"><a class="brand" href="https://rtiinstitute.id"><img src="/brand/rti-emblem.png" alt="" width="34" height="42"><span><strong>RTI CERT</strong><small>RTI Institute</small></span></a><a class="header-link" href="https://rtiinstitute.id">Situs RTI Institute</a></div></header>
<main><div class="wrap hero"><div class="copy"><p class="kicker">Pelatihan &amp; sertifikasi profesional</p><h1>Portal sertifikasi <span>sedang disiapkan.</span></h1><p class="lead">Kami sedang menyiapkan layanan pendaftaran, riwayat belajar, dan verifikasi sertifikat digital RTI Institute agar dapat digunakan dengan baik.</p><div class="actions"><a class="button" href="https://rtiinstitute.id/program">Jelajahi program pelatihan</a><a class="button secondary" href="https://rtiinstitute.id">Kembali ke RTI Institute</a></div><p class="status">Layanan sertifikasi belum tersedia saat ini. Terima kasih atas pengertian Anda.</p></div><div class="visual" aria-hidden="true"><img src="/brand/cert-people.webp" alt="" width="1080" height="720"></div></div></main>
<footer><div class="wrap footer-inner"><span>PT Riset Teknologi Indonesia · RTI Institute</span><a href="https://rtiinstitute.id">rtiinstitute.id</a></div></footer></body></html>`;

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
