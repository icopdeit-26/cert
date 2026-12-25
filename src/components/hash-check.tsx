"use client";
import { useState } from "react";

/** Berkas diperiksa di perangkat pengguna dan tidak diunggah ke server. */
export function HashCheck({ expected, en }: { expected: string; en: boolean }) {
  const [state, setState] = useState<"idle" | "match" | "differ">("idle");
  const check = async (file: File | undefined) => {
    if (!file) return;
    const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
    setState(Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("") === expected ? "match" : "differ");
  };
  return (
    <div>
      <label className="label" htmlFor="pdf">{en ? "Have the PDF? Check that it is unaltered" : "Punya berkas PDF-nya? Periksa apakah isinya masih asli"}</label>
      <input id="pdf" type="file" accept="application/pdf" className="input" onChange={(e) => void check(e.target.files?.[0])} />
      <p className="hint">{en ? "The file is checked on your device and is not uploaded." : "Berkas diperiksa di perangkat Anda dan tidak diunggah."}</p>
      <div aria-live="polite">{state === "match" && <p className="notice notice-ok mt-3">{en ? "This file is identical to the issued document." : "Berkas ini sama persis dengan dokumen yang diterbitkan."}</p>}{state === "differ" && <p className="notice notice-bad mt-3">{en ? "This file differs from the issued document. Ask the holder for the original file." : "Berkas ini berbeda dari dokumen yang diterbitkan. Minta berkas asli kepada pemegang sertifikat."}</p>}</div>
    </div>
  );
}
