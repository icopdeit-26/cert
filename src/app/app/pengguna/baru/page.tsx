import type { Metadata } from "next";
import { ActionForm, Submit } from "@/components/forms";
import { RoleFields } from "@/components/role-fields";
import { Field, PageHead, Panel } from "@/components/ui";
import { asActor, requirePerm } from "@/lib/auth";
import { refOptions } from "@/lib/records";
import { createUser } from "../actions";

export const metadata: Metadata = { title: "Undang pengguna" };
export default async function NewUser() {
  const actor = await requirePerm("users.write");
  const options = await asActor(actor, async (db) => ({ clients: await refOptions(db, "clients"), instructors: await refOptions(db, "instructors"), assessors: await refOptions(db, "assessors") }));
  return <><PageHead title="Undang pengguna" back={{ href: "/app/pengguna", label: "Pengguna dan peran" }} intro="Pengguna membuat kata sandinya sendiri melalui email, lalu mengaktifkan verifikasi dua langkah." /><Panel><ActionForm action={createUser} className="grid gap-6"><div className="grid gap-5 md:grid-cols-2"><Field label="Nama" name="name" required /><Field label="Email" name="email" type="email" required /></div><RoleFields selected={[]} links={{}} options={options} /><div><Submit>Kirim undangan</Submit></div></ActionForm></Panel></>;
}
