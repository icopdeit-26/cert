import { safeEqual } from "@/lib/crypto";
import { required } from "@/lib/env";
import { deny } from "@/lib/http";
import { runJobs } from "@/lib/jobs";

export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  if (!safeEqual(token, required("CRON_SECRET"))) return deny();
  const started = Date.now(), tally = await runJobs();
  console.log(JSON.stringify({ level: "info", at: new Date().toISOString(), event: "jobs", ms: Date.now() - started, ...tally }));
  return Response.json(tally);
}
