import type { TemplateDesign } from "@/db/schema";
import { saveDesign } from "@/app/app/template/actions";
import { label } from "@/lib/labels";
import { ActionForm, Submit } from "./forms";
import { Field, Select } from "./ui";

export function TemplateForm({ id, meta, design }: { id: string | null; meta: { code: string; name: string; certificateType: string }; design: TemplateDesign }) {
  return (
    <ActionForm action={saveDesign.bind(null, id)} className="grid gap-5">
      <div className="grid gap-5 md:grid-cols-2">
        <Field label="Nama template" name="name" defaultValue={meta.name} required />
        {id ? <input type="hidden" name="code" value={meta.code} /> : <Field label="Kode" name="code" defaultValue={meta.code} required hint="Misalnya TPL-TRN." />}
        {id ? <input type="hidden" name="certificateType" value={meta.certificateType} /> : <Select name="certificateType" label="Jenis sertifikat" value={meta.certificateType} options={["attendance", "completion", "passing", "competency"].map((v) => [v, label(v)])} />}
        <Select name="orientation" label="Orientasi" value={design.orientation} options={[["landscape", "Mendatar"], ["portrait", "Tegak"]]} />
        <Select name="language" label="Bahasa keterangan" value={design.language} options={[["id", "Bahasa Indonesia"], ["en", "English"]]} />
        <Field label="Judul sertifikat" name="heading" defaultValue={design.heading} required maxLength={60} />
        <Field label="Kalimat pembuka" name="preamble" defaultValue={design.preamble} required maxLength={120} />
        <div className="md:col-span-2"><Field label="Pernyataan sebelum nama program" name="statement" defaultValue={design.statement} required maxLength={240} /></div>
        <Field label="Warna aksen" name="accent" type="color" defaultValue={design.accent} /><Field label="Warna utama" name="ink" type="color" defaultValue={design.ink} />
      </div>
      <fieldset className="grid gap-4"><legend className="label">Penandatangan</legend>{[0, 1, 2].map((i) => <div key={i} className="grid gap-4 md:grid-cols-2"><Field label={`Nama ${i + 1}`} name={`signName${i}`} defaultValue={design.signatories[i]?.name} required={i === 0} /><Field label={`Jabatan ${i + 1}`} name={`signTitle${i}`} defaultValue={design.signatories[i]?.title} required={i === 0} /></div>)}</fieldset>
      <div className="grid gap-5 md:grid-cols-2"><Field label="Catatan kaki" name="footer" defaultValue={design.footer} maxLength={160} />
        <div><label className="label" htmlFor="partnerLogo">Logo mitra</label><input id="partnerLogo" name="partnerLogo" type="file" accept=".png,.jpg,.jpeg" className="input" /><p className="hint">Hanya tampil pada skema atas nama mitra yang memiliki dasar kewenangan.</p>{design.partnerLogoFileId && <label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" name="removeLogo" />Hapus logo yang tersimpan</label>}</div></div>
      <div className="flex flex-wrap gap-6"><label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="showHours" defaultChecked={design.showHours} />Tampilkan jam pelatihan</label><label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="showWatermark" defaultChecked={design.showWatermark} />Tampilkan latar heksagon</label></div>
      <div><Submit>{id ? "Simpan sebagai versi baru" : "Buat template"}</Submit></div>
    </ActionForm>
  );
}
