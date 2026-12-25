import { Shell } from "@/components/shell";
import { requireActor } from "@/lib/auth";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const actor = await requireActor("participant");
  return <Shell home={{ href: "/portal", label: "Beranda" }} name={actor.name} role="Peserta" account="/portal/akun" groups={[{ title: "Belajar", items: [{ href: "/portal/pelatihan", label: "Pelatihan" }, { href: "/portal/sertifikat", label: "Sertifikat saya" }, { href: "/portal/paspor", label: "Learning Passport" }] }, { title: "Bantuan dan akun", items: [{ href: "/portal/layanan", label: "Layanan" }, { href: "/portal/profil", label: "Profil dan persetujuan" }, { href: "/portal/akun", label: "Keamanan akun" }] }]}>{children}</Shell>;
}
