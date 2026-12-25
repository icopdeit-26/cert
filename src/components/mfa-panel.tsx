"use client";
import Link from "next/link";
import { useActionState } from "react";
import { submitMfa } from "@/app/(auth)/actions";
import { Message } from "./forms";
import { Field } from "./ui";

/** Satu komponen untuk semua tahap: setelah kode benar, sesi berganti dan halaman dirender ulang, tetapi kode pemulihan harus tetap tampil. */
export function MfaPanel({ mode, qr, secret }: { mode: "enroll" | "verify" | "done"; qr?: string; secret?: string }) {
  const [state, action, pending] = useActionState(submitMfa, {});
  if (state.ok) return (
    <><h1 className="mb-6 text-4xl">Verifikasi dua langkah aktif</h1><div role="status" className="notice notice-ok"><p>{state.ok}</p><ul className="mt-3 grid grid-cols-2 gap-2 font-mono text-lg">{state.detail?.map((c) => <li key={c}>{c}</li>)}</ul></div><Link href="/masuk" className="btn btn-primary mt-6">Saya sudah menyimpannya, lanjutkan</Link></>
  );
  if (mode === "done") return <><h1 className="text-4xl">Anda sudah masuk</h1><Link href="/masuk" className="btn btn-primary mt-6 w-fit">Lanjutkan</Link></>;
  const enroll = mode === "enroll";
  return (
    <>
      <h1 className="text-4xl">{enroll ? "Aktifkan verifikasi dua langkah" : "Masukkan kode"}</h1>
      <p className="mt-2 mb-6 text-muted">{enroll ? "Peran Anda mewajibkan verifikasi dua langkah. Pindai kode ini dengan aplikasi autentikator, misalnya Google Authenticator atau Microsoft Authenticator." : "Buka aplikasi autentikator Anda, atau pakai salah satu kode pemulihan."}</p>
      {enroll && <div className="mb-6 flex flex-wrap items-center gap-5"><img src={qr} width={190} height={190} alt="QR Code untuk aplikasi autentikator" className="rounded-xl border border-line" /><div className="text-sm"><p className="text-muted">Tidak bisa memindai? Ketik kunci ini:</p><code className="mt-1 block max-w-48 break-all text-base font-semibold">{secret}</code></div></div>}
      <form action={action} className="grid gap-5">
        <Field label={enroll ? "Kode 6 digit dari aplikasi" : "Kode 6 digit atau kode pemulihan"} name="code" autoComplete="one-time-code" inputMode={enroll ? "numeric" : "text"} required maxLength={14} />
        <Message state={state} />
        <button className="btn btn-primary w-full" disabled={pending}>{pending ? "Memproses…" : "Verifikasi"}</button>
      </form>
      <Link href="/lupa-sandi" className="mt-5 text-sm font-semibold text-royal hover:underline">Tidak bisa masuk?</Link>
    </>
  );
}
