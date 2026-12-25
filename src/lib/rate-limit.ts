import "server-only";
import { sql } from "drizzle-orm";
import { headers } from "next/headers";
import { asSystem } from "@/db/client";
import { securityEvent } from "./audit";
import { keyedHash } from "./crypto";
import { UserError } from "./errors";

/** Ambil entri terakhir karena entri pertama X-Forwarded-For dapat diisi sendiri oleh klien. */
export async function clientIpHash() {
  const raw = (await headers()).get(process.env.TRUSTED_IP_HEADER ?? "x-forwarded-for") ?? "unknown";
  return keyedHash(`ip:${raw.split(",").at(-1)!.trim()}`);
}
export async function hit(bucket: string, limit: number, windowSeconds: number): Promise<boolean> {
  return asSystem(async (db) => {
    const { rows } = await db.execute<{ hits: number }>(sql`insert into rate_limits(bucket, window_start, hits) values (${bucket}, now(), 1)
      on conflict (bucket) do update set
        hits = case when rate_limits.window_start < now() - make_interval(secs => ${windowSeconds}) then 1 else rate_limits.hits + 1 end,
        window_start = case when rate_limits.window_start < now() - make_interval(secs => ${windowSeconds}) then now() else rate_limits.window_start end
      returning hits`);
    const hits = rows[0]!.hits;
    if (hits === limit + 1) await securityEvent(db, "rate_limited", "warning", { detail: bucket.split(":")[0] });
    return hits <= limit;
  });
}
export async function limitOrThrow(name: string, key: string, limit: number, windowSeconds: number) {
  if (!(await hit(`${name}:${key}`, limit, windowSeconds))) throw new UserError("Terlalu banyak percobaan. Tunggu beberapa menit, lalu coba lagi.");
}
