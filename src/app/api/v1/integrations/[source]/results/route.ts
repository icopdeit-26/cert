import { asSystem } from "@/db/client";
import { deny, PRIVATE } from "@/lib/http";
import { authentic, receiveResults } from "@/lib/integration";
import { clientIpHash, hit } from "@/lib/rate-limit";

export async function POST(request: Request, { params }: { params: Promise<{ source: string }> }) {
  const { source } = await params;
  if (!["trainlive", "camsrti"].includes(source) || !process.env.INTEGRATION_API_SECRET) return deny();
  if (!(await hit(`integration:${source}:${await clientIpHash()}`, 60, 60))) return deny(429);
  if (Number(request.headers.get("content-length") ?? 0) > 2_000_000) return Response.json({ error: "payload_too_large" }, { status: 413, headers: PRIVATE });
  const raw = await request.text();
  if (raw.length > 2_000_000) return Response.json({ error: "payload_too_large" }, { status: 413, headers: PRIVATE });
  if (!authentic(source, request.headers, raw)) return Response.json({ error: "invalid_signature" }, { status: 401, headers: PRIVATE });
  const key = request.headers.get("idempotency-key") ?? "";
  if (!/^[A-Za-z0-9._:-]{8,120}$/.test(key)) return Response.json({ error: "idempotency_key_required" }, { status: 400, headers: PRIVATE });
  const r = await asSystem((db) => receiveResults(db, source, key, raw));
  return Response.json(r.body, { status: r.status, headers: PRIVATE });
}
