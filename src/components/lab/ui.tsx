import type { ReactNode } from "react";

export function PageTitle({ title, sub, right }: { title: string; sub?: string; right?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="text-[22px] font-semibold">{title}</h1>{sub && <p className="mt-1 text-sm text-ink-3">{sub}</p>}</div>
      {right}
    </div>
  );
}

export function Panel({ title, children, note, className = "" }: { title?: string; children: ReactNode; note?: string; className?: string }) {
  return (
    <section className={`card min-w-0 p-4 sm:p-5 ${className}`}>
      {title && <h2 className="mb-3 text-[15px] font-semibold">{title}</h2>}
      <div className="min-w-0 overflow-x-auto" tabIndex={0} role="region" aria-label={title ?? "Panel content"}>{children}</div>
      {note && <p className="mt-3 text-xs text-ink-3">{note}</p>}
    </section>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[13px] text-ink-3">{label}</p>
      <p className="tabular mt-0.5 text-[22px] font-semibold leading-tight">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-ink-3">{hint}</p>}
    </div>
  );
}

export function StatGrid({ children }: { children: ReactNode }) {
  return <div className="card grid grid-cols-2 gap-x-6 gap-y-5 p-5 sm:grid-cols-3 lg:grid-cols-4">{children}</div>;
}

/** Horizontal bars with direct labels. */
export function BarList({ rows, empty = "No data yet", format = (n: number) => n.toLocaleString() }: { rows: { label: string; value: number; sub?: string }[]; empty?: string; format?: (n: number) => string }) {
  if (!rows.length) return <p className="text-sm text-ink-3">{empty}</p>;
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.label}>
          <div className="mb-1 flex justify-between gap-3 text-sm"><span className="truncate">{r.label}</span><span className="tabular shrink-0 font-medium">{format(r.value)}{r.sub && <span className="font-normal text-ink-3"> · {r.sub}</span>}</span></div>
          <div className="h-2 rounded-full bg-sunken"><div className="h-2 rounded-full bg-accent" style={{ width: `${(r.value / max) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}

/** Daily columns: two series (started, completed) drawn side by side. */
export function Columns({ data, a, b, aLabel, bLabel }: { data: Record<string, number | string>[]; a: string; b: string; aLabel: string; bLabel: string }) {
  const max = Math.max(1, ...data.map((d) => Number(d[a]) || 0));
  const w = 100 / Math.max(1, data.length);
  return (
    <figure>
      <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="h-36 w-full" role="img" aria-label={`${aLabel} and ${bLabel} per day`}>
        {data.map((d, i) => {
          const ha = ((Number(d[a]) || 0) / max) * 38;
          const hb = ((Number(d[b]) || 0) / max) * 38;
          return (
            <g key={String(d.day)}>
              <rect x={i * w + w * 0.12} y={40 - ha} width={w * 0.36} height={ha} fill="var(--color-line-strong)" rx="0.4" />
              <rect x={i * w + w * 0.52} y={40 - hb} width={w * 0.36} height={hb} fill="var(--color-accent)" rx="0.4" />
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-2 flex items-center justify-between text-xs text-ink-3">
        <span>{String(data[0]?.day ?? "")}</span>
        <span className="flex gap-3"><span className="inline-flex items-center gap-1"><i className="inline-block h-2 w-2 rounded-sm bg-line-strong" />{aLabel}</span><span className="inline-flex items-center gap-1"><i className="inline-block h-2 w-2 rounded-sm bg-accent" />{bLabel}</span></span>
        <span>{String(data.at(-1)?.day ?? "")}</span>
      </figcaption>
    </figure>
  );
}

export function Funnel({ steps }: { steps: { label: string; value: number }[] }) {
  const top = Math.max(1, steps[0]?.value ?? 1);
  return (
    <ol className="space-y-2">
      {steps.map((s, i) => (
        <li key={s.label} className="grid grid-cols-[minmax(110px,160px)_1fr_auto] items-center gap-3 text-sm">
          <span className="text-ink-2">{s.label}</span>
          <div className="h-7 rounded-md bg-sunken"><div className="flex h-7 items-center rounded-md bg-accent-soft" style={{ width: `${Math.max(2, (s.value / top) * 100)}%` }} /></div>
          <span className="tabular w-24 text-right font-medium">{s.value.toLocaleString()}{i > 0 && steps[i - 1]!.value > 0 && <span className="font-normal text-ink-3"> · {Math.round((s.value / steps[i - 1]!.value) * 100)}%</span>}</span>
        </li>
      ))}
    </ol>
  );
}

export function Badge({ tone = "neutral", children }: { tone?: "neutral" | "ok" | "warn" | "danger" | "accent"; children: ReactNode }) {
  const cls = { neutral: "bg-sunken text-ink-2", ok: "bg-ok-soft text-ok", warn: "bg-warn-soft text-warn", danger: "bg-danger-soft text-danger", accent: "bg-accent-soft text-accent" }[tone];
  return <span className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-xs font-semibold ${cls}`}>{children}</span>;
}

export function Blinded({ what }: { what: string }) {
  return (
    <div className="rounded-[12px] border border-dashed border-line-strong p-4 text-sm text-ink-2">
      <p className="font-semibold text-ink">Blinded until analysis is unlocked</p>
      <p className="mt-1">{what} stay hidden during data collection to prevent optional stopping and selective exclusion. They appear after the dataset is frozen and analysis is unlocked.</p>
    </div>
  );
}

export const pct = (x: number | null | undefined) => (x === null || x === undefined || !Number.isFinite(x) ? "—" : `${(x * 100).toFixed(1)}%`);
export const mins = (s: number | null | undefined) => (s === null || s === undefined || !Number.isFinite(Number(s)) ? "—" : `${Math.floor(Number(s) / 60)}m ${String(Math.round(Number(s) % 60)).padStart(2, "0")}s`);
export const fmtDate = (d: Date | string | null | undefined) => (d ? new Date(d).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }) : "—");
