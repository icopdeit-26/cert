import { ActionForm, Submit } from "@/components/forms";
import type { FormState } from "@/lib/action";
import { toLocal } from "@/lib/labels";
import type { Row } from "@/lib/records";
import { optionLabel, type FieldDef } from "@/lib/resources";

export function RecordForm({ fields, options, record, defaults = {}, action, submit }: { fields: FieldDef[]; options: Record<string, [string, string][]>; record: Row | null; defaults?: Record<string, string>; action: (p: FormState, f: FormData) => Promise<FormState>; submit: string }) {
  const value = (f: FieldDef) => (record ? record[f.name] : (defaults[f.name] ?? f.initial)) as string | number | boolean | Date | null | undefined;
  return (
    <ActionForm action={action} className="grid gap-5">
      {record && <input type="hidden" name="version" value={String(record.version)} />}
      <div className="grid gap-x-6 gap-y-5 md:grid-cols-2">
        {fields.map((f) => {
          const v = value(f), id = `f-${f.name}`, hint = f.hint ? `${id}-hint` : undefined;
          const common = { id, name: f.name, className: "input", "aria-describedby": hint };
          const star = f.required ? <span className="text-ember"> *</span> : null;
          if (f.type === "boolean") return <div key={f.name} className="md:col-span-2"><label className="flex min-h-11 items-center gap-3 font-semibold"><input type="checkbox" name={f.name} defaultChecked={Boolean(v)} aria-describedby={hint} />{f.label}</label>{f.hint && <p id={hint} className="hint -mt-1 pl-8">{f.hint}</p>}</div>;
          return (
            <div key={f.name} className={f.type === "textarea" ? "md:col-span-2" : ""}>
              <label className="label" htmlFor={id}>{f.label}{star}</label>
              {f.type === "textarea" ? <textarea {...common} defaultValue={String(v ?? "")} required={f.required} rows={4} />
                : f.type === "select" ? <select {...common} defaultValue={String(v ?? "")} required={f.required}>{f.options!.map((o) => <option key={o} value={o}>{optionLabel(f, o)}</option>)}</select>
                : f.type === "ref" ? <select {...common} defaultValue={String(v ?? "")} required={f.required}><option value="">Pilih</option>{(options[f.name] ?? []).map(([i, l]) => <option key={i} value={i}>{l}</option>)}</select>
                : f.type === "file" ? <><input {...common} type="file" accept=".pdf,.docx,.pptx,.xlsx,.png,.jpg,.jpeg" />{v ? <p className="hint">Berkas sudah tersimpan. Pilih berkas baru untuk menggantinya.</p> : null}</>
                : <input {...common} type={{ number: "number", money: "text", date: "date", datetime: "datetime-local", email: "email", url: "url" }[f.type as string] ?? "text"} inputMode={f.type === "money" ? "numeric" : undefined} step={f.type === "number" ? "any" : undefined} min={f.type === "number" ? f.min : undefined} max={f.type === "number" ? f.max : undefined} required={f.required}
                    defaultValue={f.type === "datetime" ? toLocal((v as Date | null) ?? null) : f.type === "money" && v != null && v !== "" ? Number(v).toLocaleString("id-ID") : String(v ?? "")} />}
              {f.hint && <p id={hint} className="hint">{f.hint}</p>}
            </div>
          );
        })}
      </div>
      <div><Submit>{submit}</Submit></div>
    </ActionForm>
  );
}
