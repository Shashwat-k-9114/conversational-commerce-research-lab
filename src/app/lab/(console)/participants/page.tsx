import Link from "next/link";
import { db } from "@/lib/db";
import { sql } from "drizzle-orm";
import { PageTitle, Panel, Badge, fmtDate } from "@/components/lab/ui";

export const metadata = { title: "Participants" };

export default async function Participants({ searchParams }: { searchParams: Promise<{ q?: string; cohort?: string; status?: string }> }) {
  const sp = await searchParams;
  const cohort = ["MAIN", "PILOT", "INTERNAL_TEST", "SYNTHETIC"].includes(sp.cohort ?? "") ? sp.cohort! : "MAIN";
  const status = ["ACTIVE", "COMPLETED", "DECLINED", "INELIGIBLE", "ABANDONED"].includes(sp.status ?? "") ? sp.status! : null;
  const q = (sp.q ?? "").replace(/[^a-f0-9-]/gi, "").slice(0, 36);
  const rows = await db().execute<{ id: string; stage: string; status: string; source: string; sequence: string | null; created_at: Date; device_category: string | null; flags: number }>(sql`
    select p.id, p.stage, p.status, p.source, a.sequence, p.created_at, p.device_category,
      (select count(*) from data_quality_flags f where f.participant_id = p.id)::int as flags
    from participants p left join sequence_assignments a on a.participant_id = p.id
    where p.cohort = ${cohort} ${status ? sql`and p.status = ${status}` : sql``} ${q ? sql`and p.id::text like ${q + "%"}` : sql``}
    order by p.created_at desc limit 200`);
  return (
    <>
      <PageTitle title="Participant explorer" sub="Everyone who started, including people who stopped early. Click an ID to see their answers and chat." />
      <form className="mb-4 flex flex-wrap gap-2" role="search">
        <input name="q" defaultValue={q} placeholder="ID prefix" className="field w-48" aria-label="Participant ID prefix" />
        <select name="cohort" defaultValue={cohort} className="field w-auto" aria-label="Cohort">{["MAIN", "PILOT", "INTERNAL_TEST", "SYNTHETIC"].map((c) => <option key={c}>{c}</option>)}</select>
        <select name="status" defaultValue={status ?? ""} className="field w-auto" aria-label="Status"><option value="">Any status</option>{["ACTIVE", "COMPLETED", "DECLINED", "INELIGIBLE", "ABANDONED"].map((c) => <option key={c}>{c}</option>)}</select>
        <button className="btn btn-secondary">Filter</button>
      </form>
      <Panel>
        <div className="overflow-x-auto">
          <table className="lab-table">
            <thead><tr><th>Participant</th><th>Status</th><th>Stage</th><th>Seq.</th><th>Source</th><th>Device</th><th>Flags</th><th>Started</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td><Link className="font-mono text-xs underline underline-offset-4" href={`/lab/participants/${r.id}`}>{r.id.slice(0, 8)}</Link></td>
                  <td><Badge tone={r.status === "COMPLETED" ? "ok" : r.status === "ACTIVE" ? "accent" : "neutral"}>{r.status}</Badge></td>
                  <td>{r.stage}</td><td>{r.sequence ?? "—"}</td><td>{r.source}</td><td>{r.device_category ?? "—"}</td>
                  <td>{r.flags ? <Badge tone="warn">{r.flags}</Badge> : "—"}</td><td className="whitespace-nowrap">{fmtDate(r.created_at)}</td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={8} className="py-8 text-center text-ink-3">No participants match.</td></tr>}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  );
}
