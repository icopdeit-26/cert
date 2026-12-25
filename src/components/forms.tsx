"use client";
import { Eye, EyeOff } from "lucide-react";
import { createContext, startTransition, useActionState, useContext, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import type { FormState } from "@/lib/action";

type Action = (prev: FormState, form: FormData) => Promise<FormState>;

const Busy = createContext(false);
export function Submit({ children, className = "btn btn-primary", ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const { pending: native } = useFormStatus();
  const pending = useContext(Busy) || native;
  return <button className={className} {...rest} disabled={pending || rest.disabled}>{pending ? "Memproses…" : children}</button>;
}
export function Message({ state }: { state: FormState }) {
  if (!state.error && !state.ok) return null;
  return (
    <div role={state.error ? "alert" : "status"} className={`notice ${state.error ? "notice-bad" : "notice-ok"}`}>
      {state.error ?? state.ok}
      {state.detail && <ul className="mt-1 list-disc pl-5">{state.detail.map((d) => <li key={d}>{d}</li>)}</ul>}
    </div>
  );
}
/** Formulir tetap memuat isian pengguna saat server menolak, dan dapat dikosongkan setelah berhasil. */
export function ActionForm({ action, children, className = "grid gap-4", clear, label, formId }: { action: Action; children: React.ReactNode; className?: string; clear?: boolean; label?: string; formId?: string }) {
  const [state, run, pending] = useActionState(action, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (clear && state.ok) ref.current?.reset(); }, [state, clear]);
  return (
    <form ref={ref} id={formId} aria-label={label} className={className} onSubmit={(e) => { e.preventDefault(); const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter); startRun(run, data); }} action={run}>
      <Busy value={pending}>{children}</Busy>
      <Message state={state} />
    </form>
  );
}
function startRun(run: (data: FormData) => void, data: FormData) {
  startTransition(() => run(data));
}
/** Tindakan berisiko meminta konfirmasi, dan alasan bila diperlukan jejaknya. */
export function ConfirmAction({ action, fields, trigger, title, text, reason, input, confirm, className = "btn btn-line btn-sm" }: {
  action: Action; fields: Record<string, string>; trigger: string; title: string; text: string; reason?: string; input?: { name: string; label: string }; confirm: string; className?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [state, run, pending] = useActionState(action, {});
  useEffect(() => { if (state.ok) dialog.current?.close(); }, [state]);
  return (
    <>
      <button type="button" className={className} onClick={() => dialog.current?.showModal()}>{trigger}</button>
      <dialog ref={dialog} className="panel" aria-label={title}>
        <form action={run} className="grid gap-4 p-6 whitespace-normal text-left text-base font-normal">
          <h2 className="text-2xl">{title}</h2>
          <p className="text-muted">{text}</p>
          {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
          {input && <label className="block"><span className="label">{input.label}</span><input name={input.name} className="input" required /></label>}
          {reason && <label className="block"><span className="label">{reason}</span><textarea name="reason" className="input" required minLength={10} maxLength={1000} /></label>}
          {state.error && <Message state={state} />}
          <div className="flex flex-wrap justify-end gap-2"><button type="button" className="btn btn-line" onClick={() => dialog.current?.close()}>Kembali</button><button className="btn btn-primary" disabled={pending}>{pending ? "Memproses…" : confirm}</button></div>
        </form>
      </dialog>
    </>
  );
}
export function PasswordField({ name, label, autoComplete, hint }: { name: string; label: string; autoComplete: string; hint?: string }) {
  const [shown, setShown] = useState(false);
  return (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <div className="relative">
        <input id={name} name={name} type={shown ? "text" : "password"} autoComplete={autoComplete} required maxLength={128} className="input pr-12" />
        <button type="button" onClick={() => setShown(!shown)} aria-pressed={shown} aria-label={shown ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"} className="absolute inset-y-0 right-0 grid w-12 place-items-center text-muted hover:text-navy">{shown ? <EyeOff size={19} /> : <Eye size={19} />}</button>
      </div>
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}
export function SelectAll({ form }: { form: string }) {
  return <label className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold"><input type="checkbox" onChange={(e) => document.querySelectorAll<HTMLInputElement>(`#${form} input[name="ids"]`).forEach((x) => { x.checked = e.target.checked; })} />Pilih semua</label>;
}
