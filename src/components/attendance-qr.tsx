"use client";
import { toDataURL } from "qrcode";
import { useCallback, useEffect, useRef, useState } from "react";
import { openQr } from "@/app/app/kelas/actions";

/** QR diganti setiap empat menit; token lama kedaluwarsa setelah lima menit. */
export function AttendanceQr({ sessionId, origin }: { sessionId: string; origin: string }) {
  const [purpose, setPurpose] = useState<"check_in" | "check_out" | null>(null);
  const [view, setView] = useState<{ image?: string; error?: string }>({});
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const refresh = useCallback(async (p: "check_in" | "check_out") => {
    const r = await openQr(sessionId, p);
    setView("error" in r ? { error: r.error } : { image: await toDataURL(`${origin}/absen/${r.token}`, { margin: 1, width: 420 }) });
  }, [sessionId, origin]);
  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);
  const start = (p: "check_in" | "check_out") => { setPurpose(p); if (timer.current) clearInterval(timer.current); void refresh(p); timer.current = setInterval(() => void refresh(p), 240_000); };
  return (
    <div>
      <div className="flex flex-wrap gap-2"><button type="button" className="btn btn-line btn-sm" onClick={() => start("check_in")}>QR check-in</button><button type="button" className="btn btn-line btn-sm" onClick={() => start("check_out")}>QR check-out</button></div>
      <div aria-live="polite">{view.error && <p className="notice notice-bad mt-3">{view.error}</p>}{view.image && <figure className="mt-4"><img src={view.image} alt={`QR ${purpose === "check_in" ? "check-in" : "check-out"} sesi`} width={300} height={300} className="rounded-xl border border-line" /><figcaption className="hint">Peserta memindai lalu masuk dengan akunnya. QR berganti otomatis.</figcaption></figure>}</div>
    </div>
  );
}
