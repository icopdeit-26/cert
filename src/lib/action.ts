import "server-only";
import { unstable_rethrow } from "next/navigation";
import { explain } from "./errors";

export type FormState = { error?: string; ok?: string; detail?: string[] };
/** Pembungkus seluruh server action: kesalahan menjadi pesan, redirect diteruskan. */
export async function attempt(run: () => Promise<FormState | void>): Promise<FormState> {
  try {
    return (await run()) ?? { ok: "Tersimpan." };
  } catch (error) {
    unstable_rethrow(error);
    return { error: explain(error) };
  }
}
export const str = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
