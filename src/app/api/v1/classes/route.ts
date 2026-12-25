import { env } from "@/lib/env";
import { deny } from "@/lib/http";
import { openClasses } from "@/lib/public-classes";
import { clientIpHash, hit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export async function GET() {
  if (!(await hit(`api-classes:${await clientIpHash()}`, 120, 60))) return deny(429);
  const data = (await openClasses()).map(({ programId: _p, objectives: _o, audience: _a, prerequisites: _r, ...c }) => ({ ...c, url: `${env.appUrl()}/pelatihan/${c.id}` }));
  return Response.json({ data }, { headers: { "Cache-Control": "public, max-age=60", "Access-Control-Allow-Origin": "https://rtiinstitute.id", Vary: "Origin" } });
}
