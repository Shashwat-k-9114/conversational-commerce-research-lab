import type { Metadata } from "next";
import { StudyApp } from "@/components/study/StudyApp";

export const metadata: Metadata = { title: "Study" };
export const dynamic = "force-dynamic";

export default async function StudyPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const clip = (v?: string) => (v ? v.replace(/[^A-Za-z0-9_.-]/g, "").slice(0, 120) : undefined);
  return <StudyApp source={clip(sp.src)} campaign={clip(sp.c)} preview={clip(sp.preview)} />;
}
