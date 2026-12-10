import { recruitmentBySource, dailyTrend, attritionByStage, distribution, ageGroups } from "@/lib/server/lab";
import { PageTitle, Panel, BarList, Columns, pct } from "@/components/lab/ui";
import { headers } from "next/headers";

export const metadata = { title: "Recruitment" };

export default async function Recruitment() {
  const [sources, trend, attrition, device, os, geo] = await Promise.all([recruitmentBySource(), dailyTrend(30), attritionByStage(), distribution("device_category"), distribution("os_family"), ageGroups()]);
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  return (
    <>
      <PageTitle title="Recruitment" sub="Main study only. Pilot and test records are excluded." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Daily starts and completions (30 days)"><Columns data={trend as unknown as Record<string, number | string>[]} a="started" b="completed" aLabel="Started" bLabel="Completed" /></Panel>
        <Panel title="Completion rate by source">
          <BarList rows={sources.map((s) => ({ label: s.source, value: Number(s.completed), sub: `${Number(s.started)} started · ${pct(Number(s.started) ? Number(s.completed) / Number(s.started) : null)}` }))} />
        </Panel>
        <Panel title="Where unfinished participants stopped" note="Active and abandoned records by last stage reached.">
          <BarList rows={attrition.map((a) => ({ label: a.stage, value: Number(a.n) }))} />
        </Panel>
        <Panel title="Devices"><BarList rows={[...device.map((d) => ({ label: d.k, value: Number(d.n) })), ...os.map((d) => ({ label: `OS: ${d.k}`, value: Number(d.n) }))]} /></Panel>
        <Panel title="Self-reported age groups" note={`Groups smaller than 5 are suppressed to reduce re-identification risk (${geo.suppressed} suppressed).`}>
          <BarList rows={geo.rows.map((g) => ({ label: g.k, value: Number(g.n) }))} />
        </Panel>
        <Panel title="Source-specific links" note="Links only enrol participants while the study is in PILOT or LIVE_COLLECTION. Unknown source codes are recorded as 'direct'.">
          <ul className="space-y-1.5 text-sm">
            {["reddit", "surveycircle", "surveyswap", "linkedin", "whatsapp", "academic", "direct"].map((s) => (
              <li key={s} className="break-all rounded-[8px] bg-sunken px-2.5 py-1.5 font-mono text-xs">{origin}/?src={s}</li>
            ))}
          </ul>
        </Panel>
      </div>
    </>
  );
}
