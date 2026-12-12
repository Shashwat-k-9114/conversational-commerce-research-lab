import Link from "next/link";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { PageTitle, Panel, Stat, StatGrid, Badge, fmtDate, mins } from "@/components/lab/ui";
import { DownloadButtons } from "@/components/lab/Actions";
import { findProduct } from "@/lib/catalogue";

export const metadata = { title: "Responses" };
export const dynamic = "force-dynamic";

type Row = {
  id: string; created_at: Date; completed_at: Date | null; status: string; first_condition: string | null;
  age: string | null; gender: string | null;
  trust_t: number | null; trust_g: number | null; buy_t: number | null; buy_g: number | null;
  product_t: string | null; product_g: string | null; preferred: string | null; wrote_own: string | null; feedback: string | null;
};

const CONDITION = { T: "Rule-based", G: "AI (LLM)" } as const;
const productName = (id: string | null) => (id ? findProduct(id)?.name ?? id : "none");
const n1 = (x: number | null) => (x === null || x === undefined ? "—" : Number(x).toFixed(1));

export default async function Responses() {
  const [counts] = await db().execute<{ started: number; completed: number; in_progress: number; withdrawn: number; median_seconds: number | null; today: number }>(sql`
    select count(*)::int as started,
      count(*) filter (where status = 'COMPLETED')::int as completed,
      count(*) filter (where status = 'ACTIVE')::int as in_progress,
      count(*) filter (where status = 'WITHDRAWN')::int as withdrawn,
      percentile_cont(0.5) within group (order by extract(epoch from completed_at - consented_at)) filter (where status = 'COMPLETED') as median_seconds,
      count(*) filter (where status = 'COMPLETED' and completed_at > now() - interval '24 hours')::int as today
    from participants where cohort = 'MAIN'`);

  // One row per completed participant. Trust = mean of the 3 trust items; "buy" = purchase-intention item (1–7).
  const rows = await db().execute<Row>(sql`
    with q as (
      select r.participant_id, s.condition,
        avg(r.value) filter (where r.item_id in ('tias06','tias10','tias11'))::float as trust,
        max(r.value) filter (where r.item_id = 'pi01')::float as buy
      from questionnaire_responses r join experimental_sessions s on s.id = r.session_id
      group by r.participant_id, s.condition),
    pick as (
      select s.participant_id, s.condition, sel.product_id
      from experimental_sessions s join selections sel on sel.session_id = s.id),
    fin as (
      select participant_id,
        max(value) filter (where item_id = 'pref01') as pref, max(value) filter (where item_id = 'mc01') as mc,
        max(text_value) filter (where item_id = 'fb01') as fb
      from questionnaire_responses where block = 'FINAL' group by participant_id)
    select p.id, p.created_at, p.completed_at, p.status, a.first_condition,
      b.answers->>'ageBracket' as age, b.answers->>'gender' as gender,
      qt.trust as trust_t, qg.trust as trust_g, qt.buy as buy_t, qg.buy as buy_g,
      pt.product_id as product_t, pg.product_id as product_g,
      case fin.pref when 0 then 'No preference' when 1 then a.first_condition when 2 then a.second_condition end as preferred,
      case fin.mc when 0 then 'Not sure' when 1 then a.first_condition when 2 then a.second_condition when 3 then 'Both' when 4 then 'Neither' end as wrote_own,
      fin.fb as feedback
    from participants p
      left join sequence_assignments a on a.participant_id = p.id
      left join baseline_responses b on b.participant_id = p.id
      left join q qt on qt.participant_id = p.id and qt.condition = 'T'
      left join q qg on qg.participant_id = p.id and qg.condition = 'G'
      left join pick pt on pt.participant_id = p.id and pt.condition = 'T'
      left join pick pg on pg.participant_id = p.id and pg.condition = 'G'
      left join fin on fin.participant_id = p.id
    where p.cohort = 'MAIN' and p.status = 'COMPLETED'
    order by p.completed_at desc limit 500`);

  const label = (c: string | null) => (c === "T" || c === "G" ? CONDITION[c] : c ?? "—");
  const c = counts!;
  return (
    <>
      <PageTitle title="Responses" sub="Every completed participant, newest first. Click an ID for their full answers and chat." right={<DownloadButtons />} />
      <StatGrid>
        <Stat label="Completed" value={c.completed} hint={`${c.today} in the last 24 h`} />
        <Stat label="In progress" value={c.in_progress} />
        <Stat label="Started" value={c.started} hint="Includes people who stopped early" />
        <Stat label="Withdrawn" value={c.withdrawn} />
        <Stat label="Median time" value={mins(c.median_seconds as number)} hint="Consent → finish" />
      </StatGrid>
      <Panel className="mt-6" title={`Completed responses (${rows.length})`} note="Trust = average of the 3 trust questions (1–7). Buy = how likely to buy the chosen product (1–7; blank if nothing was chosen).">
          <table className="lab-table">
            <thead><tr>
              <th>ID</th><th>Finished</th><th>Saw first</th><th>Age</th>
              <th>Trust · rule-based</th><th>Trust · AI</th><th>Buy · rule-based</th><th>Buy · AI</th>
              <th>Picked · rule-based</th><th>Picked · AI</th><th>Preferred</th><th>Seemed to write own replies</th><th>Comment</th>
            </tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td><Link className="font-mono text-xs underline underline-offset-4" href={`/lab/participants/${r.id}`}>{r.id.slice(0, 8)}</Link></td>
                  <td className="whitespace-nowrap">{fmtDate(r.completed_at)}</td>
                  <td>{label(r.first_condition)}</td><td>{r.age ?? "—"}</td>
                  <td className="tabular">{n1(r.trust_t)}</td><td className="tabular">{n1(r.trust_g)}</td>
                  <td className="tabular">{n1(r.buy_t)}</td><td className="tabular">{n1(r.buy_g)}</td>
                  <td className="whitespace-nowrap">{productName(r.product_t)}</td><td className="whitespace-nowrap">{productName(r.product_g)}</td>
                  <td>{r.preferred ? <Badge tone="accent">{label(r.preferred)}</Badge> : "—"}</td>
                  <td>{label(r.wrote_own)}</td>
                  <td className="max-w-[18rem] truncate" title={r.feedback ?? ""}>{r.feedback ?? ""}</td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={13} className="py-8 text-center text-ink-3">No completed responses yet. Share the study link to start collecting.</td></tr>}
            </tbody>
          </table>
      </Panel>
    </>
  );
}
