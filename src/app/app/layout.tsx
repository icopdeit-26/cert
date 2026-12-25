import { Shell } from "@/components/shell";
import { requireActor } from "@/lib/auth";
import { navigation } from "@/lib/nav";

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const actor = await requireActor("staff", "delivery");
  return <Shell groups={navigation(actor)} home={{ href: "/app", label: "Beranda" }} name={actor.name} role={actor.roles.map((r) => r.name).join(", ")} account="/app/akun">{children}</Shell>;
}
