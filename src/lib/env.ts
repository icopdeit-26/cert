import "server-only";

const DB_URL = () => required("DATABASE_URL");

export function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Variabel lingkungan ${name} belum diisi.`);
  return value;
}
/** Rahasia minimal 32 byte (64 hex). Nilai pendek ditolak supaya salah konfigurasi terlihat sejak awal. */
export function secret(name: string): Buffer {
  const value = required(name);
  if (!/^[0-9a-f]{64,}$/i.test(value)) throw new Error(`${name} harus berupa minimal 32 byte heksadesimal.`);
  return Buffer.from(value, "hex");
}
export const env = {
  databaseUrl: DB_URL,
  appUrl: () => required("APP_URL").replace(/\/$/, ""),
  secureCookies: () => env.appUrl().startsWith("https://"),
  smtp: () => {
    const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, SMTP_FROM } = process.env;
    if (!SMTP_HOST || !SMTP_FROM) return null;
    const port = Number(SMTP_PORT ?? 465);
    return { host: SMTP_HOST, port, secure: port === 465, from: SMTP_FROM, auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASSWORD ?? "" } : undefined };
  },
};
