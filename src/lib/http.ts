import "server-only";
import { notFound } from "next/navigation";
import { can, getActor, type Actor } from "./auth";
import type { Permission } from "./rbac";

export const PRIVATE = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
export const deny = (status = 404) => Response.json({ error: status === 401 ? "Silakan masuk terlebih dahulu." : status === 429 ? "Terlalu banyak permintaan." : "Tidak ditemukan." }, { status, headers: PRIVATE });
export async function apiActor(...anyOf: Permission[]): Promise<Actor | Response> {
  const actor = await getActor();
  if (!actor) return deny(401);
  return anyOf.length === 0 || anyOf.some((p) => can(actor, p)) ? actor : deny();
}
export const fileResponse = (content: Uint8Array, name: string, mime: string, inline = false) =>
  new Response(new Uint8Array(content), { headers: { ...PRIVATE, "Content-Type": mime, "Content-Length": String(content.length), "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${name.replace(/[^A-Za-z0-9._ -]/g, "-")}"; filename*=UTF-8''${encodeURIComponent(name)}` } });
export const uuidOr404 = (v: string) => (/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v) ? v : notFound());
