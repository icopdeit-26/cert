"use server";
import { redirect } from "next/navigation";
import { attempt, str, type FormState } from "@/lib/action";
import { UserError } from "@/lib/errors";
import { clientIpHash, limitOrThrow } from "@/lib/rate-limit";
import { findToken } from "@/lib/verify";

export async function search(_: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    await limitOrThrow("verify-number", await clientIpHash(), 15, 600);
    const number = str(form, "number").slice(0, 80), holder = str(form, "holder").slice(0, 160);
    if (number.length < 5 || holder.length < 3) throw new UserError("Isi nomor sertifikat dan nama lengkap yang tertulis di sertifikat.");
    const token = await findToken(number, holder);
    // Jawaban sama untuk nomor yang tidak ada dan nama yang tidak cocok, agar nomor tidak dapat ditebak-tebak.
    if (!token) throw new UserError("Tidak ada sertifikat dengan kombinasi nomor dan nama tersebut. Periksa ejaan dan gelarnya, atau pindai QR Code.");
    redirect(`/verify/${token}`);
  });
}
