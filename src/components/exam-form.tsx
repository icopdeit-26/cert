"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { autosave, finish } from "@/app/portal/actions";

type Q = { id: string; kind: string; prompt: string; options: string[]; points: number };
export function ExamForm({ attemptId, questions, initial, secondsLeft, back }: { attemptId: string; questions: Q[]; initial: Record<string, string>; secondsLeft: number; back: string }) {
  const router = useRouter();
  const [answers, setAnswers] = useState(initial);
  const [left, setLeft] = useState(secondsLeft);
  const [note, setNote] = useState("Jawaban disimpan otomatis.");
  const [busy, setBusy] = useState(false);
  const latest = useRef(initial), dirty = useRef(false), dialog = useRef<HTMLDialogElement>(null), sent = useRef(false);
  const send = useCallback(async () => {
    if (sent.current) return;
    sent.current = true;
    setBusy(true);
    const r = await finish(attemptId, latest.current);
    if (r.error) { setNote(r.error); sent.current = false; setBusy(false); } else router.replace(back);
  }, [attemptId, back, router]);
  // Sisa waktu dihitung dari server saat halaman dibuka, sehingga jam perangkat tidak berpengaruh.
  useEffect(() => {
    const opened = performance.now();
    const t = setInterval(() => { const s = Math.max(0, Math.round(secondsLeft - (performance.now() - opened) / 1000)); setLeft(s); if (s === 0) { clearInterval(t); void send(); } }, 1000);
    return () => clearInterval(t);
  }, [secondsLeft, send]);
  useEffect(() => {
    const t = setInterval(() => { if (!dirty.current || sent.current) return; dirty.current = false; void autosave(attemptId, latest.current).then((r) => setNote(r.error ?? `Tersimpan ${new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}`)).catch(() => { dirty.current = true; setNote("Koneksi terputus. Jawaban akan dicoba disimpan lagi."); }); }, 5000);
    return () => clearInterval(t);
  }, [attemptId]);
  const set = (id: string, v: string) => { latest.current = { ...latest.current, [id]: v }; dirty.current = true; setAnswers(latest.current); };
  const done = questions.filter((q) => answers[q.id]).length, clock = `${String(Math.floor(left / 60)).padStart(2, "0")}:${String(left % 60).padStart(2, "0")}`;
  return (
    <div>
      <div className="sticky top-[3.7rem] z-10 mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-line bg-white py-3 lg:top-0"><p><span className={`font-serif text-3xl tabular-nums ${left < 300 ? "text-bad" : ""}`} role="timer">{clock}</span><span className="ml-3 text-muted">{done} dari {questions.length} terjawab</span></p><div className="flex items-center gap-4"><span className="text-sm text-muted" aria-live="polite">{note}</span><button type="button" className="btn btn-primary" onClick={() => dialog.current?.showModal()} disabled={busy}>Kumpulkan</button></div></div>
      <ol className="grid gap-8">{questions.map((q, i) => <li key={q.id}><fieldset><legend className="mb-3 text-lg font-semibold"><span className="mr-2 text-muted">{i + 1}.</span><span className="whitespace-pre-line">{q.prompt}</span></legend>
        {q.kind === "choice" ? <div className="grid gap-2">{q.options.map((o) => <label key={o} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-line px-4 py-2 has-checked:border-royal has-checked:bg-wash"><input type="radio" name={q.id} checked={answers[q.id] === o} onChange={() => set(q.id, o)} />{o}</label>)}</div> : <textarea aria-label={`Jawaban soal ${i + 1}`} className="input min-h-40" value={answers[q.id] ?? ""} maxLength={8000} onChange={(e) => set(q.id, e.target.value)} />}</fieldset></li>)}</ol>
      <dialog ref={dialog} className="panel" aria-label="Kumpulkan ujian"><div className="grid gap-4 p-6"><h2 className="text-2xl">Kumpulkan ujian?</h2><p className="text-muted">{done < questions.length ? `Masih ada ${questions.length - done} soal yang belum dijawab. ` : ""}Jawaban tidak dapat diubah setelah dikumpulkan.</p><div className="flex justify-end gap-2"><button type="button" className="btn btn-line" onClick={() => dialog.current?.close()}>Kembali ke soal</button><button type="button" className="btn btn-primary" disabled={busy} onClick={() => { dialog.current?.close(); void send(); }}>Kumpulkan</button></div></div></dialog>
    </div>
  );
}
