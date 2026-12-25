import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { toDataURL } from "qrcode";
import { MfaPanel } from "@/components/mfa-panel";
import { beginEnrollment } from "@/lib/account";
import { readSession } from "@/lib/auth";

export const metadata: Metadata = { title: "Verifikasi dua langkah" };
export default async function MfaPage() {
  const current = await readSession();
  if (!current) redirect("/masuk");
  const stage = current.session.stage, enroll = stage === "enroll" ? await beginEnrollment(current.user) : null;
  return <MfaPanel mode={stage === "full" ? "done" : enroll ? "enroll" : "verify"} qr={enroll ? await toDataURL(enroll.uri, { margin: 1, width: 190 }) : undefined} secret={enroll?.base32} />;
}
