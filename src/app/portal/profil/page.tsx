import { desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, ConfirmAction, Submit } from "@/components/forms";
import { Facts, Field, PageHead, Panel } from "@/components/ui";
import { participantConsents, participantProfiles, participants } from "@/db/schema";
import { asActor, requireActor } from "@/lib/auth";
import { fmtDateTime } from "@/lib/labels";
import { saveProfile, setMarketing } from "../actions";

export const metadata: Metadata = { title: "Profil" };
export default async function ProfilePage() {
  const actor = await requireActor("participant");
  const d = await asActor(actor, async (db) => ({ p: (await db.select().from(participants))[0]!, x: (await db.select().from(participantProfiles))[0], c: (await db.select().from(participantConsents).where(eq(participantConsents.purpose, "program_information")).orderBy(desc(participantConsents.recordedAt)).limit(1))[0] }));
  return (
    <>
      <PageHead title="Profil dan persetujuan" />
      <Panel title="Identitas pada sertifikat" note="Perubahan nama atau email memerlukan pemeriksaan petugas"><Facts items={[["Nama lengkap", d.p.fullName], ["Email", d.p.email], ["Nomor peserta", d.p.participantNo]]} /><p className="mt-5"><Link href="/portal/layanan" className="font-semibold text-royal underline">Ajukan koreksi nama</Link></p></Panel>
      <Panel title="Data profesional"><ActionForm action={saveProfile} className="grid gap-5"><div className="grid gap-5 md:grid-cols-2"><Field label="Telepon" name="phone" type="tel" defaultValue={d.p.phone ?? ""} /><Field label="Institusi" name="institution" defaultValue={d.p.institution ?? ""} /><Field label="Jabatan" name="position" defaultValue={d.p.position ?? ""} /><Field label="Pendidikan terakhir" name="education" defaultValue={d.x?.education ?? ""} /></div><Field label="Profil LinkedIn" name="linkedinUrl" type="url" defaultValue={d.x?.linkedinUrl ?? ""} /><div><label className="label" htmlFor="professionalSummary">Ringkasan profesional</label><textarea id="professionalSummary" name="professionalSummary" className="input" defaultValue={d.x?.professionalSummary ?? ""} maxLength={2000} /></div><div><Submit>Simpan profil</Submit></div></ActionForm></Panel>
      <Panel title="Informasi program berikutnya"><p className="mb-4 text-muted">{d.c?.granted ? `Anda mengizinkan RTI Institute mengirim informasi program sejak ${fmtDateTime(d.c.recordedAt)}.` : "Anda tidak menerima informasi program lewat email. Pemberitahuan pelatihan dan sertifikat tetap dikirim."}</p>{d.c?.granted ? <ConfirmAction action={setMarketing.bind(null, false) as never} fields={{}} trigger="Tarik persetujuan" className="btn btn-line" title="Tarik persetujuan?" text="Anda tidak lagi menerima informasi program." confirm="Tarik" /> : <ConfirmAction action={setMarketing.bind(null, true) as never} fields={{}} trigger="Izinkan informasi program" className="btn btn-line" title="Izinkan informasi program?" text="Kami akan mengirim informasi program yang relevan ke email Anda. Persetujuan ini dapat ditarik kapan saja." confirm="Izinkan" />}</Panel>
    </>
  );
}
