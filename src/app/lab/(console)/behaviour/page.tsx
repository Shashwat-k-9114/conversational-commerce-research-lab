import { behaviour } from "@/lib/server/lab";
import { PageTitle, Panel, Stat, StatGrid, Blinded, pct, mins } from "@/components/lab/ui";

export const metadata = { title: "Behaviour" };

export default async function Behaviour() {
  const b = await behaviour();
  const p = (b.pooled ?? {}) as Record<string, number>;
  return (
    <>
      <PageTitle title="Behavioural analytics" sub="Main study. Pooled across conditions during collection." />
      <StatGrid>
        <Stat label="Sessions" value={p.sessions ?? 0} />
        <Stat label="Mean messages per session" value={p.mean_messages ? Number(p.mean_messages).toFixed(1) : "—"} />
        <Stat label="Chose nothing" value={pct(p.no_selection_rate)} />
        <Stat label="Chose a recommended product" value={pct(p.chose_recommended_rate)} />
        <Stat label="Mean simulated spend" value={p.mean_price ? `₹${Math.round(p.mean_price).toLocaleString("en-IN")}` : "—"} hint="Notional; nothing was bought" />
        <Stat label="Median decision time" value={mins(p.median_decision_seconds)} hint="Elapsed, not active time" />
      </StatGrid>
      <div className="mt-6">
        {b.blinded ? <Blinded what="Condition-specific behaviour (by assistant)" /> : (
          <Panel title="By condition (unlocked)">
            <table className="lab-table tabular"><thead><tr><th>Condition</th><th>Sessions</th><th>Mean messages</th><th>Chose nothing</th><th>Chose recommended</th><th>Mean spend</th><th>Median decision</th></tr></thead>
              <tbody>{(b.byCondition as Record<string, number | string>[]).map((r) => (
                <tr key={String(r.condition)}><td>{r.condition}</td><td>{r.sessions}</td><td>{Number(r.mean_messages).toFixed(2)}</td><td>{pct(Number(r.no_selection_rate))}</td><td>{pct(Number(r.chose_recommended_rate))}</td><td>₹{Math.round(Number(r.mean_price ?? 0)).toLocaleString("en-IN")}</td><td>{mins(Number(r.median_decision_seconds))}</td></tr>
              ))}</tbody></table>
          </Panel>
        )}
      </div>
    </>
  );
}
