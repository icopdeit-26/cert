import "server-only";
import { sql } from "drizzle-orm";
import { asPublic, asSystem } from "@/db/client";
import { certificateVerifications } from "@/db/schema";
import { getSetting } from "./settings";

export type PublicCertificate = { certificateNo: string; recipientName: string; programTitle: string; certificateType: string; issuerName: string; issuedAt: string; validUntil: string | null; status: string; documentSha256: string | null; historical: boolean };
export const maskName = (name: string) => name.split(/\s+/).map((w) => (w.length <= 2 ? w : `${w[0]}${"•".repeat(Math.min(5, w.length - 1))}`)).join(" ");
export async function lookup(token: string, channel: "web" | "api", ipHash: string): Promise<PublicCertificate | null> {
  const raw = /^[A-Za-z0-9_-]{43}$/.test(token) ? (await asPublic((db) => db.execute<{ r: (PublicCertificate & { id: string }) | null }>(sql`select public_certificate(${token}) r`))).rows[0]!.r : null;
  return asSystem(async (db) => {
    await db.insert(certificateVerifications).values({ certificateId: raw?.id ?? null, channel, outcome: raw ? raw.status : "not_found", ipHash });
    if (!raw) return null;
    const { id: _id, ...rest } = raw;
    return { ...rest, recipientName: (await getSetting(db, "verification.name_display")) === "masked" ? maskName(rest.recipientName) : rest.recipientName };
  });
}
export const findToken = async (number: string, holder: string) => (await asPublic((db) => db.execute<{ t: string | null }>(sql`select public_certificate_token(${number}, ${holder}) t`))).rows[0]!.t;
