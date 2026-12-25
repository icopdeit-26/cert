const SECRETS = ["AUTH_SECRET", "TOTP_ENCRYPTION_KEY", "AUTH_RATE_LIMIT_SECRET", "CRON_SECRET", "INTEGRATION_API_SECRET"];

/** Nama variabel yang kosong, salah format, atau memakai rahasia yang sama. Nilainya tidak pernah dikembalikan. */
export function configProblems(env: Record<string, string | undefined> = process.env): string[] {
  const bad = SECRETS.filter((key, i) => {
    // Tanpa rahasia ini API integrasi tertutup dan bagian lain tetap berjalan.
    if (key === "INTEGRATION_API_SECRET" && !env[key]) return false;
    return !/^[0-9a-f]{64,}$/i.test(env[key] ?? "") || SECRETS.slice(0, i).some((other) => env[other] === env[key]);
  });
  if (!/^https?:\/\/[^/\s]+\/?$/.test(env.APP_URL ?? "")) bad.unshift("APP_URL");
  // Akun pemilik database dapat melewati Row Level Security, jadi hanya akun aplikasi yang diterima.
  const [, user] = /^postgres(?:ql)?:\/\/([^:@/\s]+):[^@\s]+@[^/\s]+\/\S+$/.exec(env.DATABASE_URL ?? "") ?? [];
  if (user !== (env.APP_DB_ROLE || "rticert_app")) bad.unshift("DATABASE_URL");
  return bad;
}
