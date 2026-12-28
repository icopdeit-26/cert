import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { env } from "@/lib/env";

describe("kebijakan keamanan SMTP", () => {
  beforeEach(() => {
    vi.stubEnv("SMTP_HOST", "smtp.example.invalid");
    vi.stubEnv("SMTP_FROM", "sender@example.invalid");
    vi.stubEnv("SMTP_USER", "");
    vi.stubEnv("SMTP_PASSWORD", "");
  });
  afterEach(() => { vi.unstubAllEnvs(); });

  it("menggunakan TLS implisit untuk port 465", () => {
    vi.stubEnv("SMTP_PORT", "465");
    expect(env.smtp()).toMatchObject({ secure: true, requireTLS: false });
  });

  it.each(["25", "587", "2525"])("mewajibkan STARTTLS pada port %s", (port) => {
    vi.stubEnv("SMTP_PORT", port);
    expect(env.smtp()).toMatchObject({
      secure: false, requireTLS: true, ignoreTLS: false, opportunisticTLS: false,
      tls: { rejectUnauthorized: true, minVersion: "TLSv1.2" },
      disableFileAccess: true, disableUrlAccess: true,
    });
  });

  it.each(["localhost", "127.0.0.1", "::1"])("tidak mengecualikan TLS untuk relay %s", (host) => {
    vi.stubEnv("SMTP_HOST", host);
    vi.stubEnv("SMTP_PORT", "587");
    expect(env.smtp()).toMatchObject({ requireTLS: true });
  });

  it("menahan email bila SMTP tidak dikonfigurasi", () => {
    vi.stubEnv("SMTP_HOST", "");
    expect(env.smtp()).toBeNull();
  });
});
