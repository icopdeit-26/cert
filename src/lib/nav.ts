import type { Actor } from "./auth";
import type { Permission } from "./rbac";
import { RESOURCES } from "./resources";

export type NavGroup = { title: string; items: { href: string; label: string }[] };
const own: { group: string; href: string; label: string; perm: Permission; first?: boolean }[] = [
  { group: "Operasional", href: "/app/kalender", label: "Kalender", perm: "batches.read", first: true },
  { group: "Sertifikasi", href: "/app/sertifikasi", label: "Antrean persetujuan", perm: "certificates.read", first: true },
  { group: "Sertifikasi", href: "/app/sertifikat", label: "Sertifikat terbit", perm: "certificates.read", first: true },
  { group: "Sertifikasi", href: "/app/template", label: "Template sertifikat", perm: "certificates.read", first: true },
  { group: "Layanan", href: "/app/tiket", label: "Tiket layanan", perm: "tickets.read", first: true },
  { group: "Layanan", href: "/app/antrean", label: "Notifikasi dan pekerjaan", perm: "notifications.write" },
  { group: "Orang dan mitra", href: "/app/impor", label: "Impor data", perm: "participants.import" },
  { group: "Orang dan mitra", href: "/app/impor", label: "Impor data", perm: "imports.approve" },
  { group: "Tata kelola", href: "/app/laporan", label: "Laporan", perm: "reports.read", first: true },
  { group: "Tata kelola", href: "/app/pengguna", label: "Pengguna dan peran", perm: "users.write", first: true },
  { group: "Tata kelola", href: "/app/audit", label: "Jejak audit", perm: "audit.read", first: true },
  { group: "Tata kelola", href: "/app/pengaturan", label: "Pengaturan", perm: "settings.write" },
];
export function navigation(actor: Actor): NavGroup[] {
  return ["Operasional", "Sertifikasi", "Program", "Orang dan mitra", "Layanan", "Tata kelola"].map((title) => {
    const pages = own.filter((p) => p.group === title && actor.perms.has(p.perm));
    // Pengajar bekerja dari halaman kelas; daftar data induk tidak relevan untuk mereka.
    const data = Object.entries(RESOURCES).filter(([key, r]) => r.group === title && !r.noNav && actor.perms.has(r.read) && (actor.scope === "staff" || key === "batches")).map(([key, r]) => ({ href: `/app/data/${key}`, label: r.title }));
    const items = [...pages.filter((p) => p.first), ...data, ...pages.filter((p) => !p.first)].map(({ href, label }) => ({ href, label }));
    return { title, items: items.filter((i, n) => items.findIndex((j) => j.href === i.href) === n) };
  }).filter((g) => g.items.length);
}
