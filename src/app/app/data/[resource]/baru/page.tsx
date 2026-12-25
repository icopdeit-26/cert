import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RecordForm } from "@/components/record-form";
import { PageHead, Panel } from "@/components/ui";
import { asActor, requirePerm } from "@/lib/auth";
import { refOptions, visibleFields } from "@/lib/records";
import { RESOURCES } from "@/lib/resources";
import { save } from "../../actions";

export const metadata: Metadata = { title: "Data baru" };
export default async function NewRecord({ params, searchParams }: { params: Promise<{ resource: string }>; searchParams: Promise<Record<string, string>> }) {
  const { resource } = await params, query = await searchParams;
  const def = RESOURCES[resource];
  if (!def) notFound();
  const actor = await requirePerm(def.write);
  const fields = visibleFields(def, actor);
  const options = await asActor(actor, async (db) => { const o: Record<string, [string, string][]> = {}; for (const f of fields) if (f.type === "ref") o[f.name] = await refOptions(db, f.ref!); return o; });
  const back = /^\/app\/[a-z0-9/-]+$/i.test(query.kembali ?? "") ? query.kembali! : null;
  return <><PageHead title={`Tambah ${def.one}`} back={{ href: back ?? `/app/data/${resource}`, label: def.title }} /><Panel><RecordForm fields={fields} options={options} record={null} defaults={query} action={save.bind(null, resource, null, back)} submit={`Simpan ${def.one}`} /></Panel></>;
}
