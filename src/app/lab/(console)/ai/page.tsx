import { aiOps } from "@/lib/server/lab";
import { PageTitle, Panel, Stat, StatGrid, pct } from "@/components/lab/ui";

export const metadata = { title: "AI operations" };

export default async function AiOps() {
  const a = await aiOps();
  const g0 = a.g as Record<string, unknown>;
  const n = (k: string) => Number(g0[k] ?? 0);
  return (
    <>
      <PageTitle title="AI operations" sub="Operational health of both assistants. Pooled metrics are not outcome measures." />
      <StatGrid>
        <Stat label="LLM requests today" value={`${a.quota.requests_used} / ${a.quota.request_limit}`} hint={`${a.quota.requests_reserved} reserved`} />
        <Stat label="Tokens today" value={`${Number(a.quota.input_tokens).toLocaleString()} in · ${Number(a.quota.output_tokens).toLocaleString()} out`} />
        <Stat label="LLM responses (all time)" value={n("g_responses")} />
        <Stat label="LLM error rate" value={pct(n("g_responses") ? n("g_errors") / n("g_responses") : null)} />
        <Stat label="Retried" value={n("g_retried")} />
        <Stat label="Grounding drops" value={n("g_grounding_dropped")} hint="Invalid product ids removed" />
        <Stat label="LLM latency p50 / p95" value={n("g_p50") ? `${Math.round(n("g_p50"))} / ${Math.round(n("g_p95"))} ms` : "—"} />
        <Stat label="Rule-based replies" value={n("t_responses")} hint={`${n("t_unknown")} not understood (${pct(n("t_responses") ? n("t_unknown") / n("t_responses") : null)})`} />
      </StatGrid>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel title="Frozen model configuration">
          <dl className="grid grid-cols-[140px_1fr] gap-y-1.5 text-sm">
            <dt className="text-ink-3">Provider</dt><dd>{a.config.provider}</dd>
            <dt className="text-ink-3">Model</dt><dd className="font-mono text-xs">{a.config.model}</dd>
            <dt className="text-ink-3">Prompt version</dt><dd>{a.config.promptVersion}</dd>
            <dt className="text-ink-3">Settings</dt><dd className="font-mono text-xs">{JSON.stringify(a.config.settings)}</dd>
            <dt className="text-ink-3">Timeout / retries</dt><dd>{a.config.timeoutMs} ms / {a.config.maxRetries}</dd>
            <dt className="text-ink-3">Rule-based version</dt><dd>{a.config.traditional}</dd>
          </dl>
        </Panel>
        <Panel title="Technical errors">
          {a.errors.length ? <table className="lab-table tabular"><thead><tr><th>Area</th><th>Class</th><th>Count</th></tr></thead><tbody>{a.errors.map((e) => <tr key={e.area + e.error_class}><td>{e.area}</td><td>{e.error_class}</td><td>{e.n}</td></tr>)}</tbody></table> : <p className="text-sm text-ink-3">None recorded.</p>}
        </Panel>
        <Panel title="Daily quota ledger (last 14 days)" className="lg:col-span-2">
          <div className="overflow-x-auto"><table className="lab-table tabular"><thead><tr><th>Day</th><th>Limit</th><th>Used</th><th>Reserved</th><th>Input tokens</th><th>Output tokens</th><th>Failures</th></tr></thead>
            <tbody>{(a.days as Record<string, unknown>[]).map((d) => <tr key={String(d.day)}><td>{String(d.day)}</td><td>{String(d.request_limit)}</td><td>{String(d.requests_used)}</td><td>{String(d.requests_reserved)}</td><td>{String(d.input_tokens)}</td><td>{String(d.output_tokens)}</td><td>{String(d.failures)}</td></tr>)}</tbody></table></div>
        </Panel>
      </div>
    </>
  );
}
