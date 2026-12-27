"use client";
import { LogOut, Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { signOut } from "@/app/(auth)/actions";
import type { NavGroup } from "@/lib/nav";
import { Brand } from "./ui";

export function Shell({ groups, home, name, role, account, children }: { groups: NavGroup[]; home: { href: string; label: string }; name: string; role: string; account: string; children: React.ReactNode }) {
  const path = usePathname();
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join("");
  const drawer = useRef<HTMLDialogElement>(null);
  useEffect(() => drawer.current?.close(), [path]);
  const link = (i: { href: string; label: string }) => {
    const on = path === i.href || (i.href !== home.href && path.startsWith(`${i.href}/`)) || (i.href === "/app/data/batches" && path.startsWith("/app/kelas")) || (i.href === "/app/data/participants" && path.startsWith("/app/peserta"));
    return <li key={i.href}><Link href={i.href} className="nav-link" aria-current={on ? "page" : undefined}>{i.label}</Link></li>;
  };
  const menu = (
    <nav aria-label="Menu utama" className="work-menu pb-6">
      <ul className="mb-3">{link(home)}</ul>
      {groups.map((g) => <details key={g.title} open className="mb-3"><summary className="min-h-9 px-3 py-2 font-bold text-muted">{g.title}</summary><ul>{g.items.map(link)}</ul></details>)}
    </nav>
  );
  const user = (
    <div className="flex items-center justify-between gap-2 border-t border-line pt-3">
      <Link href={account} className="flex min-w-0 items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-wash"><span className="account-avatar" aria-hidden="true">{initials}</span><span className="min-w-0"><span className="block truncate text-sm font-semibold">{name}</span><span className="block truncate text-xs text-muted">{role}</span></span></Link>
      <form action={signOut}><button className="grid size-11 place-items-center rounded-lg text-muted hover:bg-wash hover:text-navy" aria-label="Keluar"><LogOut size={18} /></button></form>
    </div>
  );
  return (
    <div className="work-layout lg:grid lg:grid-cols-[17.5rem_minmax(0,1fr)]">
      <a href="#isi" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:bg-white focus:p-3">Langsung ke isi</a>
      <aside className="work-sidebar sticky top-0 hidden h-dvh flex-col px-3 py-5 lg:flex"><Link href={home.href} className="mb-5 px-3"><Brand /></Link><div className="min-h-0 flex-1 overflow-y-auto">{menu}</div>{user}</aside>
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-white px-4 py-2.5 lg:hidden"><Link href={home.href}><Brand /></Link><button type="button" className="grid size-11 place-items-center" aria-label="Buka menu" onClick={() => drawer.current?.showModal()}><Menu /></button></header>
      <dialog ref={drawer} aria-label="Menu" className="m-0 ml-auto h-dvh max-h-none w-[min(21rem,88vw)]"><div className="flex h-full flex-col bg-white p-4"><div className="mb-3 flex justify-between"><Brand /><button type="button" className="grid size-11 place-items-center" aria-label="Tutup menu" onClick={() => drawer.current?.close()}><X /></button></div><div className="min-h-0 flex-1 overflow-y-auto">{menu}</div>{user}</div></dialog>
      <main id="isi" className="work-main min-w-0 px-4 py-7 sm:px-8 lg:px-10"><div className="mx-auto max-w-7xl">{children}</div></main>
    </div>
  );
}
