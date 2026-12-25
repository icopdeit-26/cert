import { eq } from "drizzle-orm";
import { Shell } from "@/components/shell";
import { corporateClients } from "@/db/schema";
import { asActor, requireActor } from "@/lib/auth";

export default async function CorporateLayout({ children }: { children: React.ReactNode }) {
  const actor = await requireActor("corporate");
  const [c] = actor.clientId ? await asActor(actor, (db) => db.select({ name: corporateClients.name }).from(corporateClients).where(eq(corporateClients.id, actor.clientId!))) : [];
  return <Shell home={{ href: "/korporat", label: "Beranda" }} name={actor.name} role={c?.name ?? "Administrator korporasi"} account="/korporat/akun" groups={[{ title: "Perusahaan", items: [{ href: "/korporat/pegawai", label: "Pegawai" }, { href: "/korporat/pelatihan", label: "Pelatihan" }, { href: "/korporat/sertifikat", label: "Sertifikat" }, { href: "/korporat/layanan", label: "Permintaan" }, { href: "/korporat/akun", label: "Keamanan akun" }] }]}>{children}</Shell>;
}
