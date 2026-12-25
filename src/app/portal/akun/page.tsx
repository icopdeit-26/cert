import type { Metadata } from "next";
import { AccountPanel } from "@/components/account-panel";
export const metadata: Metadata = { title: "Akun saya" };
export default function Page() { return <AccountPanel />; }
