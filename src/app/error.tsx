"use client";
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <main className="mx-auto max-w-lg px-5 py-24"><h1 className="text-4xl">Halaman gagal dimuat</h1><p className="mt-3 text-muted">Terjadi kesalahan di server. Coba lagi. Bila berulang, sampaikan kode ini kepada administrator: {error.digest ?? "tidak tersedia"}</p><button className="btn btn-primary mt-6" onClick={reset}>Coba lagi</button></main>;
}
