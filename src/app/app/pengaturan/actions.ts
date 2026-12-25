"use server";
import { revalidatePath } from "next/cache";
import { systemSettings } from "@/db/schema";
import { attempt, str, type FormState } from "@/lib/action";
import { audit } from "@/lib/audit";
import { asActor, requirePerm } from "@/lib/auth";
import { UserError } from "@/lib/errors";
import { settingProblem, SETTINGS, type SettingKey } from "@/lib/settings";

export async function saveSettings(_: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await requirePerm("settings.write");
    await asActor(actor, async (db) => {
      for (const key of Object.keys(SETTINGS) as SettingKey[]) {
        const value = str(form, key), problem = settingProblem(key, value);
        if (problem) throw new UserError(`${SETTINGS[key].label}: ${problem}`);
        await db.insert(systemSettings).values({ key, value, description: SETTINGS[key].label, updatedBy: actor.userId }).onConflictDoUpdate({ target: systemSettings.key, set: { value, updatedAt: new Date(), updatedBy: actor.userId } });
      }
      await audit(db, actor, "settings.update", "system_settings", null, Object.fromEntries((Object.keys(SETTINGS) as SettingKey[]).map((k) => [k, str(form, k)])));
    });
    revalidatePath("/app/pengaturan");
    return { ok: "Pengaturan tersimpan. Sertifikat yang sudah terbit tidak berubah." };
  });
}
