import type { Metadata } from "next";
import { requireResearcherPage } from "@/lib/server/auth";
import { getExperiment } from "@/lib/server/ops";
import { syncConfigVersion } from "@/lib/server/lab";
import { Nav } from "./Nav";

export const metadata: Metadata = { title: { default: "Research Lab", template: "%s · Research Lab" } };
export const dynamic = "force-dynamic";

export default async function LabLayout({ children }: { children: React.ReactNode }) {
  const r = await requireResearcherPage();
  await syncConfigVersion();
  const exp = await getExperiment();
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[232px_1fr]">
      <aside className="border-r border-line bg-surface lg:sticky lg:top-0 lg:h-dvh lg:overflow-y-auto"><Nav name={r.displayName} state={exp.lifecycleState} /></aside>
      <main id="main" className="min-w-0 px-4 py-6 sm:px-8 sm:py-8">{children}</main>
    </div>
  );
}
