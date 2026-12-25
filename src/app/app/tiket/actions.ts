"use server";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { participants, serviceTickets } from "@/db/schema";
import { attempt, str, type FormState } from "@/lib/action";
import { audit } from "@/lib/audit";
import { asActor, requirePerm } from "@/lib/auth";
import { env } from "@/lib/env";
import { UserError } from "@/lib/errors";
import { label } from "@/lib/labels";
import { queueEmail } from "@/lib/notify";
import { SLA_HOURS } from "@/lib/tickets";

export async function updateTicket(id: string, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await requirePerm("tickets.write");
    const status = str(form, "status"), priority = str(form, "priority"), resolution = str(form, "resolution");
    if (!["open", "in_progress", "resolved", "rejected"].includes(status) || !(priority in SLA_HOURS)) throw new UserError("Pilihan tidak dikenal.");
    if (["resolved", "rejected"].includes(status) && resolution.length < 15) throw new UserError("Tulis penyelesaian minimal 15 karakter. Pelanggan akan membacanya.");
    await asActor(actor, async (db) => {
      const [t] = await db.select().from(serviceTickets).where(eq(serviceTickets.id, id)).for("update");
      if (!t) throw new UserError("Tiket tidak ditemukan.");
      const closed = ["resolved", "rejected"].includes(status);
      await db.update(serviceTickets).set({ status, priority, resolution: resolution || null, assignedTo: str(form, "takeover") === "on" ? actor.userId : t.assignedTo, resolvedAt: closed ? (t.resolvedAt ?? new Date()) : null, dueAt: priority !== t.priority ? new Date(t.createdAt.getTime() + SLA_HOURS[priority]! * 3_600_000) : t.dueAt, updatedAt: new Date() }).where(eq(serviceTickets.id, id));
      await audit(db, actor, "ticket.update", "service_tickets", id, { from: t.status, to: status });
      const [p] = t.participantId && status !== t.status ? await db.select().from(participants).where(eq(participants.id, t.participantId)) : [];
      if (p) await queueEmail(db, { template: "ticket.update", to: p.email, participantId: p.id, key: `ticket:${id}:${status}:${Date.now()}`, vars: { nama: p.fullName, nomor: t.ticketNo, status: label(status).toLowerCase(), alasan: resolution, tautan: `${env.appUrl()}/portal/layanan` } });
    });
    revalidatePath("/app/tiket", "layout");
    return { ok: "Tiket diperbarui." };
  });
}
