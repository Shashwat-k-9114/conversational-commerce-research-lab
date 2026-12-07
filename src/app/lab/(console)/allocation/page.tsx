import { allocationTable } from "@/lib/server/lab";
import { getExperiment } from "@/lib/server/ops";
import { PageTitle, Panel } from "@/components/lab/ui";
import { SEQUENCE_PLAN } from "@/lib/randomisation";
import { db } from "@/lib/db";
import { sql } from "drizzle-orm";

export const metadata = { title: "Allocation" };

export default async function Allocation() {
  const exp = await getExperiment();
  const [main, pilot] = await Promise.all([allocationTable("MAIN"), allocationTable("PILOT")]);
  const versions = await db().execute<{ config_version_id: string; n: number }>(sql`select config_version_id, count(*)::int as n from participants where cohort = 'MAIN' group by 1`);
  const order = await db().execute<{ first_condition: string; first_task: string; n: number }>(sql`select a.first_condition, a.first_task, count(*)::int as n from sequence_assignments a join participants p on p.id = a.participant_id where a.cohort = 'MAIN' and p.status = 'COMPLETED' group by 1,2 order by 1,2`);
  const table = (rows: typeof main) => (
    <table className="lab-table tabular">
      <thead><tr><th>Sequence</th><th>Period 1</th><th>Period 2</th><th>Assigned</th><th>Completed</th><th>Active</th><th>Withdrawn/abandoned</th></tr></thead>
      <tbody>{(["A", "B", "C", "D"] as const).map((s) => {
        const r = rows.find((x) => x.sequence === s);
        const p = SEQUENCE_PLAN[s];
        return <tr key={s}><td className="font-semibold">{s}</td><td>{p.first.condition} · {p.first.task}</td><td>{p.second.condition} · {p.second.task}</td>
          <td>{r?.assigned ?? 0}</td><td>{r?.completed ?? 0}</td><td>{r?.active ?? 0}</td><td>{r?.withdrawn_or_abandoned ?? 0}</td></tr>;
      })}</tbody>
    </table>
  );
  return (
    <>
      <PageTitle title="Experimental allocation" sub="Permuted blocks of four; each block contains A, B, C and D once. Participants are never reassigned." />
      <div className="grid gap-6">
        <Panel title="Main study"><div className="overflow-x-auto">{table(main)}</div></Panel>
        <Panel title="Order and task balance among completers (main)" note="Withdrawn participants' slots are not reused, so completed counts can drift from perfect balance.">
          <table className="lab-table tabular"><thead><tr><th>First condition</th><th>First task</th><th>Completed</th></tr></thead>
            <tbody>{order.map((o) => <tr key={o.first_condition + o.first_task}><td>{o.first_condition}</td><td>{o.first_task}</td><td>{o.n}</td></tr>)}</tbody></table>
        </Panel>
        <Panel title="Pilot"><div className="overflow-x-auto">{table(pilot)}</div></Panel>
        <Panel title="Configuration versions (main)" note={`Allocation seed fingerprint (SHA-256): ${exp.allocationSeedHash?.slice(0, 16) ?? "—"}…`}>
          <ul className="text-sm">{versions.length ? versions.map((v) => <li key={v.config_version_id}><span className="kbd">{v.config_version_id}</span> · {v.n} participants</li>) : <li className="text-ink-3">No main-study participants yet.</li>}</ul>
        </Panel>
      </div>
    </>
  );
}
