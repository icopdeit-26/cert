"use server";
import { and, eq, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { asSystem } from "@/db/client";
import { participants, userRoles, users } from "@/db/schema";
import { sendAccountEmail } from "@/lib/account";
import { attempt, type FormState } from "@/lib/action";
import { audit } from "@/lib/audit";
import { asActor, requirePerm } from "@/lib/auth";
import { UserError } from "@/lib/errors";

export async function invite(id: string): Promise<FormState> {
  return attempt(async () => {
    const actor = await requirePerm("participants.write");
    const [p] = await asActor(actor, (db) => db.select().from(participants).where(and(eq(participants.id, id), isNull(participants.deletedAt))));
    if (!p) throw new UserError("Peserta tidak ditemukan.");
    await asSystem(async (db) => {
      let [u] = await db.select().from(users).where(eq(users.participantId, id));
      if (u?.status === "active") throw new UserError("Peserta sudah memiliki akun aktif.");
      if (!u) {
        const [taken] = await db.select({ id: users.id }).from(users).where(sql`lower(${users.email}) = ${p.email.toLowerCase()}`);
        if (taken) throw new UserError("Email ini sudah dipakai akun lain.");
        [u] = await db.insert(users).values({ email: p.email.toLowerCase(), name: p.fullName, status: "invited", participantId: id }).returning();
        await db.insert(userRoles).values({ userId: u!.id, roleCode: "participant", assignedBy: actor.userId });
      }
      await sendAccountEmail(db, u!, "set_password");
      await audit(db, actor, "account.invite", "participants", id);
    });
    revalidatePath(`/app/peserta/${id}`);
    return { ok: "Undangan akun masuk antrean email." };
  });
}
