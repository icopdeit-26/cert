import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { toDataURL } from "qrcode";
import { changePassword, confirmMfa, disableMfa, endOtherSessions, renewCodes } from "@/app/akun-actions";
import { asSystem } from "@/db/client";
import { sessions, users } from "@/db/schema";
import { beginEnrollment, needsMfa } from "@/lib/account";
import { requireActor } from "@/lib/auth";
import { fmtDateTime } from "@/lib/labels";
import { ActionForm, PasswordField, Submit } from "./forms";
import { Field, PageHead, Panel, Table } from "./ui";

const device = (ua: string | null) => (!ua ? "Perangkat tidak dikenal" : `${/Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Peramban lain"} di ${/Android/.test(ua) ? "Android" : /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "macOS" : "perangkat lain"}`);
export async function AccountPanel() {
  const actor = await requireActor();
  const { u, list } = await asSystem(async (db) => ({ u: (await db.select().from(users).where(eq(users.id, actor.userId)))[0]!, list: await db.select().from(sessions).where(and(eq(sessions.userId, actor.userId), eq(sessions.stage, "full"), isNull(sessions.revokedAt), gt(sessions.expiresAt, new Date()))).orderBy(desc(sessions.lastSeenAt)).limit(20) }));
  const enroll = u.mfaEnabledAt ? null : await beginEnrollment(u);
  const qr = enroll ? await toDataURL(enroll.uri, { margin: 1, width: 200 }) : undefined;
  return (
    <>
      <PageHead title="Akun saya" intro={`${u.name}, ${u.email}`} />
      <Panel title="Verifikasi dua langkah" note={u.mfaEnabledAt ? `Aktif sejak ${fmtDateTime(u.mfaEnabledAt)}` : "Menambah lapisan keamanan saat masuk"}>
        {enroll ? <div className="grid gap-6 md:grid-cols-[13rem_1fr]"><img src={qr} alt="QR Code untuk aplikasi autentikator" width={200} height={200} className="rounded-xl border border-line" /><ActionForm action={confirmMfa}><p className="text-muted">Pindai dengan aplikasi autentikator, atau ketik kunci <code className="font-semibold text-ink [overflow-wrap:anywhere]">{enroll.base32}</code>.</p><Field label="Kode 6 digit" name="code" inputMode="numeric" autoComplete="one-time-code" required /><div><Submit>Aktifkan</Submit></div></ActionForm></div>
          : <div className="grid gap-8 md:grid-cols-2"><ActionForm action={renewCodes} label="Kode pemulihan"><Field label="Kode 6 digit untuk membuat kode pemulihan baru" name="code" inputMode="numeric" required /><div><Submit className="btn btn-line">Buat kode pemulihan baru</Submit></div></ActionForm>{!needsMfa(actor.scope) && <ActionForm action={disableMfa} label="Matikan verifikasi"><Field label="Kode 6 digit untuk mematikan" name="code" id="code-off" inputMode="numeric" required /><div><Submit className="btn btn-bad">Matikan verifikasi dua langkah</Submit></div></ActionForm>}</div>}
      </Panel>
      <Panel title="Ganti kata sandi"><ActionForm action={changePassword} clear className="grid max-w-xl gap-5"><PasswordField label="Kata sandi saat ini" name="current" autoComplete="current-password" /><PasswordField label="Kata sandi baru" name="password" autoComplete="new-password" hint="Minimal 12 karakter." /><div><Submit>Ganti kata sandi</Submit></div></ActionForm></Panel>
      <Panel title="Sesi aktif" flush action={list.length > 1 ? <ActionForm action={endOtherSessions as never} className="grid gap-2"><Submit className="btn btn-line btn-sm">Akhiri sesi lain</Submit></ActionForm> : undefined}><Table rows={list} empty="" columns={[{ head: "Perangkat", cell: (s) => <>{device(s.userAgent)}{s.id === actor.sessionId && <span className="ml-2 text-sm font-semibold text-ok">Perangkat ini</span>}</> }, { head: "Masuk", cell: (s) => fmtDateTime(s.createdAt) }, { head: "Terakhir aktif", cell: (s) => fmtDateTime(s.lastSeenAt) }]} /></Panel>
    </>
  );
}
