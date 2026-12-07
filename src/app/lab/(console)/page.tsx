import { overview } from "@/lib/server/lab";
import { PageTitle, Panel, Stat, StatGrid, Funnel, pct, mins } from "@/components/lab/ui";

export const metadata = { title: "Overview" };

export default async function Overview() {
  const o = await overview();
  const f = o.funnel as Record<string, number>;
  const n = (k: string) => Number(f[k] ?? 0);
  const target = o.experiment.mainTarget;
  const q = o.quota;
  return (
    <>
      <PageTitle title="Overview" sub={`Main study · state ${o.experiment.lifecycleState}${o.experiment.enrolmentPaused ? " · enrolment paused" : ""}`} />
      <StatGrid>
        <Stat label="Landing visits" value={o.visits} hint="Aggregate counter, all sources" />
        <Stat label="Started (eligibility)" value={n("started")} />
        <Stat label="Eligible" value={n("eligible")} />
        <Stat label="Consented" value={n("consented")} />
        <Stat label="Active now" value={n("active")} hint="Consented, not finished" />
        <Stat label="Completed" value={n("completed")} />
        <Stat label="Valid completions" value={o.validCompletions} hint={`${o.excluded} excluded by recorded decision`} />
        <Stat label="Withdrawn" value={o.withdrawn} />
        <Stat label="Completion rate" value={pct(o.completionRate)} hint="Completed ÷ consented" />
        <Stat label="Median duration" value={mins(f.median_seconds as unknown as number)} hint="Consent → completion" />
        <Stat label="Technical failure rate" value={pct(o.technicalFailureRate)} hint="Errors ÷ assistant turns" />
        <Stat label="LLM quota today" value={`${q.requests_used} / ${q.request_limit}`} hint={`${q.requests_reserved} reserved for active participants`} />
      </StatGrid>
      <div className="mt-6 grid gap-6 lg:grid-cols-[2fr_1fr]">
        <Panel title="Recruitment funnel (main study)">
          <Funnel steps={[{ label: "Started", value: n("started") }, { label: "Eligible", value: n("eligible") }, { label: "Consented", value: n("consented") }, { label: "Completed", value: n("completed") }, { label: "Valid", value: o.validCompletions }]} />
        </Panel>
        <Panel title="Target progress" note="The stopping rule is preregistered: recruitment closes at the target of valid completions; it is never extended or shortened because of results.">
          <p className="tabular text-3xl font-semibold">{o.validCompletions}<span className="text-lg text-ink-3"> / {target}</span></p>
          <div className="progress mt-3"><i style={{ width: `${Math.min(100, (o.validCompletions / target) * 100)}%` }} /></div>
          <p className="mt-3 text-sm text-ink-3">Hard cap {o.experiment.mainHardCap} (completed + active). Pilot: {n("pilot_completed")} completed of {o.experiment.pilotTarget}. Test records: {n("test_records")}.</p>
        </Panel>
      </div>
    </>
  );
}
