import type { Metadata } from "next";
import { ActionForm, Submit } from "@/components/forms";
import { Field, PageHead, Panel, Select } from "@/components/ui";
import { asActor, requirePerm } from "@/lib/auth";
import { env } from "@/lib/env";
import { getSetting, SETTINGS, type SettingKey } from "@/lib/settings";
import { saveSettings } from "./actions";

export const metadata: Metadata = { title: "Pengaturan" };
export default async function SettingsPage() {
  const actor = await requirePerm("settings.write"), keys = Object.keys(SETTINGS) as SettingKey[];
  const v = await asActor(actor, async (db) => { const o = {} as Record<SettingKey, string>; for (const k of keys) o[k] = await getSetting(db, k); return o; });
  return (
    <>
      <PageHead title="Pengaturan" />
      <Panel title="Penerbitan dan verifikasi"><ActionForm action={saveSettings} className="grid max-w-3xl gap-5">
        <Field label="Nama penerbit" name="issuer.name" defaultValue={v["issuer.name"]} required hint="Dicetak dan disimpan pada sertifikat baru." />
        <Field label="Format nomor sertifikat" name="certificate.number_format" defaultValue={v["certificate.number_format"]} required hint="{KODE} berasal dari skema, {TAHUN} adalah tahun terbit, dan {URUT} adalah nomor enam digit." />
        <Select name="verification.name_display" label="Nama peserta pada halaman verifikasi" value={v["verification.name_display"]} options={[["full", "Tampilkan lengkap"], ["masked", "Samarkan sebagian"]]} />
        <Field label="Kontak privasi" name="privacy.contact" defaultValue={v["privacy.contact"]} required />
        <div><Submit>Simpan pengaturan</Submit></div></ActionForm></Panel>
      <Panel title="Lingkungan server" note="Nilai rahasia hanya diatur di server dan tidak pernah ditampilkan."><ul className="grid gap-2">{([["Alamat aplikasi", env.appUrl()], ["Email SMTP", env.smtp() ? "Sudah diatur" : "Belum diatur, email ditahan"], ["API integrasi", process.env.INTEGRATION_API_SECRET ? "Rahasia tersedia" : "Rahasia belum diatur, API integrasi tertutup"]] as const).map(([k, x]) => <li key={k} className="flex flex-wrap justify-between gap-3 border-b border-line py-2"><span className="text-muted">{k}</span><span className="font-medium">{x}</span></li>)}</ul></Panel>
    </>
  );
}
