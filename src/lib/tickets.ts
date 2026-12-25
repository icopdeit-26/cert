import "server-only";
import type { Db } from "@/db/client";
import { serviceTickets } from "@/db/schema";
import { audit } from "./audit";
import type { Actor } from "./auth";
import { UserError } from "./errors";
import { nextNumber } from "./numbering";

export const TICKET_KINDS = ["name_correction", "reissue", "complaint", "information", "inhouse"] as const;
/** Target penyelesaian per prioritas, dalam jam. */
export const SLA_HOURS: Record<string, number> = { high: 24, normal: 72, low: 168 };
export async function openTicket(db: Db, who: Pick<Actor, "userId" | "name">, t: { kind: string; subject: string; description: string; participantId?: string | null; clientId?: string | null; certificateId?: string | null }) {
  if (!(TICKET_KINDS as readonly string[]).includes(t.kind)) throw new UserError("Pilih jenis permintaan.");
  if (t.subject.length < 5 || t.subject.length > 150) throw new UserError("Judul permintaan 5 sampai 150 karakter.");
  if (t.description.length < 15 || t.description.length > 4000) throw new UserError("Uraian permintaan 15 sampai 4.000 karakter.");
  const priority = ["name_correction", "reissue", "complaint"].includes(t.kind) ? "high" : "normal";
  const [row] = await db.insert(serviceTickets).values({ ...t, ticketNo: await nextNumber(db, "ticket"), priority, dueAt: new Date(Date.now() + SLA_HOURS[priority]! * 3_600_000), createdBy: who.userId }).returning({ id: serviceTickets.id, no: serviceTickets.ticketNo });
  await audit(db, who, "ticket.open", "service_tickets", row!.id, { kind: t.kind });
  return row!;
}
