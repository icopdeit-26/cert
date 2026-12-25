const base = process.env.TEST_PG_URL ?? "postgresql://postgres@127.0.0.1:5433";
const u = new URL(base);
process.env.DATABASE_URL = `postgresql://rticert_app:local@${u.host}/rticert_test`;
process.env.APP_URL = "http://localhost:3000";
for (const [i, k] of ["AUTH_SECRET", "TOTP_ENCRYPTION_KEY", "AUTH_RATE_LIMIT_SECRET", "CRON_SECRET", "INTEGRATION_API_SECRET"].entries()) process.env[k] = String(i + 1).repeat(64);
export {};
