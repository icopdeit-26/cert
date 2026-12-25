import { ROLES, type RoleCode } from "@/lib/rbac";
import { Select } from "./ui";

export type LinkOptions = Record<"clients" | "instructors" | "assessors", [string, string][]>;
export function RoleFields({ selected, links, options }: { selected: string[]; links: { clientId?: string | null; instructorId?: string | null; assessorId?: string | null }; options: LinkOptions }) {
  return (
    <>
      <fieldset><legend className="label">Peran</legend><div className="grid gap-x-8 md:grid-cols-2">{(Object.keys(ROLES) as RoleCode[]).filter((c) => c !== "participant").map((c) => <label key={c} className="flex gap-3 border-b border-line py-3"><input type="checkbox" name="roles" value={c} defaultChecked={selected.includes(c)} className="mt-1" /><span><span className="font-semibold">{ROLES[c].name}</span><span className="block text-sm text-muted">{ROLES[c].description}</span></span></label>)}</div></fieldset>
      <div className="grid gap-5 md:grid-cols-3"><Select name="clientId" label="Perusahaan (administrator korporasi)" value={links.clientId ?? ""} options={options.clients} blank="Tidak ada" /><Select name="instructorId" label="Data instruktur atau fasilitator" value={links.instructorId ?? ""} options={options.instructors} blank="Tidak ada" /><Select name="assessorId" label="Data asesor" value={links.assessorId ?? ""} options={options.assessors} blank="Tidak ada" /></div>
    </>
  );
}
