import { deny, PRIVATE } from "@/lib/http";
import { clientIpHash, hit } from "@/lib/rate-limit";
import { lookup } from "@/lib/verify";

export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const ip = await clientIpHash();
  if (!(await hit(`verify:${ip}`, 60, 600))) return deny(429);
  const c = await lookup((await params).token, "api", ip);
  return c ? Response.json({ data: c }, { headers: PRIVATE }) : deny();
}
