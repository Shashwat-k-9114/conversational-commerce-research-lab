import Link from "next/link";
import { db } from "@/lib/db";
import { sql } from "drizzle-orm";
import { QUALITY_RULES } from "@/lib/server/lab";
import { PageTitle, Panel, Badge, Stat, StatGrid } from "@/components/lab/ui";
import { ActionButton } from "@/components/lab/Actions";

export const metadata = { title: "Data quality" };

export default async function Quality() {
  const flags = await db().execute<{ participant_id: string; rule: string; severity: string; decision: string | null }>(sql`
    select f.participant_id, f.rule, f.severity,
      (select e.decision from participant_exclusions e where e.participant_id = f.participant_id and e.rule = f.rule order by e.id desc limit 1) as decision
    from data_quality_flags f join participants p on p.id = f.participant_id where p.cohort = 'MAIN' order by f.created_at desc limit 300`);
  const [integrity] = await db().execute<Record<string, number>>(sql`select
    (select count(*) from participants p where cohort='MAIN' and status='COMPLETED' and (select count(*) from experimental_sessions s where s.participant_id=p.id) <> 2)::int as sessions_mismatch,
    (select count(*) from participants p where cohort='MAIN' and status='COMPLETED' and not exists (select 1 from sequence_assignments a where a.participant_id=p.id))::int as unassigned_completers,
    (select count(*) from participants p where cohort='MAIN' and consented_at is not null and not exists (select 1 from consents c where c.participant_id=p.id and c.decision='AGREED'))::int as consent_missing,
    (select count(*) from participants p where cohort='MAIN' and status='COMPLETED' and (select count(*) from questionnaire_responses q where q.participant_id=p.id and q.item_id like 'tias%') <> 24)::int as trust_items_incomplete,
    (select count(*) from experimental_sessions s join participants p on p.id=s.participant_id where p.cohort='MAIN' and p.status='COMPLETED' and not exists (select 1 from selections x where x.session_id=s.id))::int as missing_selection,
    (select count(*) from participants where cohort='MAIN' and status='ACTIVE' and last_active_at < now() - interval '2 hours')::int as stale_active`);
  const i = integrity ?? {};
  const pending = flags.filter((f) => !f.decision).length;
  return (
    <>
      <PageTitle title="Data-quality centre" sub="Flags are evidence for human review. No participant is excluded automatically, and only preregistered rules can exclude." right={<ActionButton path="/api/lab/quality" body={{ run: true }} label="Re-run quality rules" />} />
      <StatGrid>
        <Stat label="Flags awaiting a decision" value={pending} />
        <Stat label="Completed without 2 sessions" value={i.sessions_mismatch ?? 0} />
        <Stat label="Completed without assignment" value={i.unassigned_completers ?? 0} />
        <Stat label="Consent integrity issues" value={i.consent_missing ?? 0} />
        <Stat label="Trust items incomplete" value={i.trust_items_incomplete ?? 0} hint="Expected 24 per completer" />
        <Stat label="Sessions without a decision" value={i.missing_selection ?? 0} />
        <Stat label="Inactive > 2 h (abandoned?)" value={i.stale_active ?? 0} />
      </StatGrid>
      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.3fr]">
        <Panel title="Preregistered rules">
          <ul className="space-y-2 text-sm">{Object.entries(QUALITY_RULES).map(([k, r]) => <li key={k}><Badge tone={r.severity === "PREREGISTERED_EXCLUSION" ? "danger" : "warn"}>{r.severity === "PREREGISTERED_EXCLUSION" ? "exclusion" : "review"}</Badge> <strong>{k}</strong> — {r.text}</li>)}</ul>
        </Panel>
        <Panel title="Flags (main study)">
          {flags.length ? (
            <table className="lab-table"><thead><tr><th>Participant</th><th>Rule</th><th>Decision</th></tr></thead>
              <tbody>{flags.map((f) => <tr key={f.participant_id + f.rule}><td><Link className="font-mono text-xs underline underline-offset-4" href={`/lab/participants/${f.participant_id}`}>{f.participant_id.slice(0, 8)}</Link></td><td>{f.rule}</td><td>{f.decision ?? <Badge tone="warn">pending</Badge>}</td></tr>)}</tbody></table>
          ) : <p className="text-sm text-ink-3">No flags.</p>}
        </Panel>
      </div>
    </>
  );
}
