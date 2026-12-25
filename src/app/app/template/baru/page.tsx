import type { Metadata } from "next";
import { TemplateForm } from "@/components/template-form";
import { PageHead, Panel } from "@/components/ui";
import { requirePerm } from "@/lib/auth";
import { baseDesign } from "@/lib/certificate-pdf";

export const metadata: Metadata = { title: "Template baru" };
export default async function NewTemplate() {
  await requirePerm("templates.write");
  return <><PageHead title="Buat template" back={{ href: "/app/template", label: "Template sertifikat" }} intro="Pratinjau PDF tersedia setelah versi pertama disimpan." /><Panel><TemplateForm id={null} meta={{ code: "", name: "", certificateType: "completion" }} design={baseDesign("completion")} /></Panel></>;
}
