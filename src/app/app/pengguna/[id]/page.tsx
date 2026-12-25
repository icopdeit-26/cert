import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm, ConfirmAction, Submit } from "@/components/forms";
import { RoleFields } from "@/components/role-fields";
import { Badge, Facts, PageHead, Panel } from "@/components/ui";
import { userRoles, users } from "@/db/schema";
import { asActor, requirePerm } from "@/lib/auth";
import { fmtDateTime } from "@/lib/labels";
import { refOptions } from "@/lib/records";
import { updateUser, userAction } from "../actions";

export const metadata: Metadata = { title: "Pengguna" };
export default async function UserPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const actor = await requirePerm("users.write");
  const d = await asActor(actor, async (db) => { const [u] = await db.select().from(users).where(eq(users.id, id)); return u ? { u, roles: (await db.select().from(userRoles).where(eq(userRoles.userId, id))).map((r) => r.roleCode), options: { clients: await refOptions(db, "clients"), instructors: await refOptions(db, "instructors"), assessors: await refOptions(db, "assessors") } } : null; });
  if (!d) notFound();
  const { u } = d, act = (a: Parameters<typeof userAction>[1]) => userAction.bind(null, id, a) as never;
  return (
    <>
      <PageHead title={u.name} back={{ href: "/app/pengguna", label: "Pengguna dan peran" }} intro={<span className="flex gap-4"><span>{u.email}</span><Badge value={u.status} /></span>}>
        {id !== actor.userId && <>{u.status === "invited" && <ConfirmAction action={act("invite")} fields={{}} trigger="Kirim ulang undangan" className="btn btn-line" title="Kirim ulang undangan?" text="Tautan lama tidak berlaku lagi." confirm="Kirim" />}{u.mfaEnabledAt && <ConfirmAction action={act("reset_mfa")} fields={{}} trigger="Atur ulang dua langkah" className="btn btn-line" title="Atur ulang verifikasi dua langkah?" text="Pastikan identitas pemilik akun sudah diverifikasi. Pengguna harus mendaftarkan aplikasi autentikator baru saat masuk." confirm="Atur ulang" />}{u.status === "disabled" ? <ConfirmAction action={act("enable")} fields={{}} trigger="Aktifkan" className="btn btn-line" title="Aktifkan akun ini?" text="Pengguna dapat masuk kembali." confirm="Aktifkan" /> : <ConfirmAction action={act("disable")} fields={{}} trigger="Nonaktifkan" className="btn btn-bad" title="Nonaktifkan akun ini?" text="Seluruh sesi pengguna langsung berakhir." confirm="Nonaktifkan" />}</>}
      </PageHead>
      <Panel title="Keamanan akun"><Facts items={[["Email terverifikasi", fmtDateTime(u.emailVerifiedAt)], ["Verifikasi dua langkah", u.mfaEnabledAt ? `Aktif sejak ${fmtDateTime(u.mfaEnabledAt)}` : "Belum aktif"], ["Terakhir masuk", fmtDateTime(u.lastLoginAt)], ["Terkunci sampai", u.lockedUntil && u.lockedUntil > new Date() ? fmtDateTime(u.lockedUntil) : "Tidak terkunci"]]} /></Panel>
      {!u.participantId && id !== actor.userId && <Panel title="Peran"><ActionForm action={updateUser.bind(null, id)} className="grid gap-6"><RoleFields selected={d.roles} links={u} options={d.options} /><div><Submit>Simpan peran</Submit></div></ActionForm></Panel>}
    </>
  );
}
