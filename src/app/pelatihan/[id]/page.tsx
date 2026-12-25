import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { register } from "@/app/portal/actions";
import { ActionForm, Submit } from "@/components/forms";
import { PublicShell } from "@/components/public-shell";
import { Facts } from "@/components/ui";
import { getActor } from "@/lib/auth";
import { fmtNumber, fmtRange, label } from "@/lib/labels";
import { openClasses, syllabus } from "@/lib/public-classes";

export const metadata: Metadata = { title: "Pelatihan" };
export default async function PublicClass({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [[c], actor] = [await openClasses(id), await getActor()];
  if (!c) notFound();
  const topics = await syllabus(c.programId);
  const block = (title: string, text: string | null) => text && <section><h2 className="mb-2 text-2xl">{title}</h2><p className="max-w-2xl whitespace-pre-line text-lg text-[#33445f]">{text}</p></section>;
  return <PublicShell><div className="mx-auto max-w-5xl px-5 py-10 sm:px-10"><Link href="/pelatihan" className="text-sm font-semibold text-royal hover:underline">← Jadwal pelatihan</Link><h1 className="mt-3 max-w-3xl text-4xl sm:text-5xl">{c.title}</h1>
    <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_20rem]"><div className="grid content-start gap-9">{block("Tentang pelatihan", c.description)}{block("Yang akan dipelajari", c.objectives)}{topics.length > 0 && <section><h2 className="mb-2 text-2xl">Silabus</h2><ol className="divide-y divide-line border-y border-line">{topics.map((t) => <li key={t.id} className="flex justify-between gap-4 py-3"><span className="font-medium">{t.topic}</span><span className="text-muted">{fmtNumber(t.hours, 1)} jam</span></li>)}</ol></section>}{block("Untuk siapa", c.audience)}{block("Prasyarat", c.prerequisites)}</div>
      <aside className="panel h-fit p-6 lg:sticky lg:top-6"><Facts items={[["Jadwal", fmtRange(c.startsOn, c.endsOn)], ["Metode", label(c.method)], ["Durasi", `${fmtNumber(c.hours, 1)} jam`], ["Nomor batch", c.batchNo]]} /><div className="mt-6">{actor?.scope === "participant" ? <ActionForm action={register.bind(null, c.id) as never}><Submit className="btn btn-accent w-full">Daftar kelas ini</Submit></ActionForm> : <div className="grid gap-2"><Link className="btn btn-accent w-full" href="/daftar">Buat akun untuk mendaftar</Link><Link className="btn btn-line w-full" href="/masuk">Sudah punya akun</Link></div>}</div></aside></div></div></PublicShell>;
}
