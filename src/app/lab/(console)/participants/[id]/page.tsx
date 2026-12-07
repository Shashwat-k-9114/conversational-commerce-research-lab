import { notFound } from "next/navigation";
import { asc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getExperiment } from "@/lib/server/ops";
import { outcomesUnblinded } from "@/lib/lifecycle";
import { QUALITY_RULES } from "@/lib/server/lab";
import { PageTitle, Panel, Badge, Blinded, fmtDate } from "@/components/lab/ui";
import { ActionForm } from "@/components/lab/Actions";

export const metadata = { title: "Participant" };

export default async function ParticipantDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [p] = await db().select().from(schema.participants).where(eq(schema.participants.id, id));
  if (!p) notFound();
  const exp = await getExperiment();
  const unblinded = outcomesUnblinded(exp.lifecycleState);
  const [assignment] = await db().select().from(schema.sequenceAssignments).where(eq(schema.sequenceAssignments.participantId, id));
  const [consent] = await db().select().from(schema.consents).where(eq(schema.consents.participantId, id));
  const [baseline] = await db().select().from(schema.baselineResponses).where(eq(schema.baselineResponses.participantId, id));
  const sessions = await db().select().from(schema.experimentalSessions).where(eq(schema.experimentalSessions.participantId, id)).orderBy(asc(schema.experimentalSessions.period));
  const events = await db().select({ type: schema.behaviouralEvents.eventType, at: schema.behaviouralEvents.serverTimestamp, origin: schema.behaviouralEvents.origin, session: schema.behaviouralEvents.sessionId })
    .from(schema.behaviouralEvents).where(eq(schema.behaviouralEvents.participantId, id)).orderBy(asc(schema.behaviouralEvents.serverTimestamp)).limit(400);
  const flags = await db().select().from(schema.dataQualityFlags).where(eq(schema.dataQualityFlags.participantId, id));
  const decisions = await db().select().from(schema.participantExclusions).where(eq(schema.participantExclusions.participantId, id));
  const errors = await db().select().from(schema.technicalErrors).where(eq(schema.technicalErrors.participantId, id));
  const sels = unblinded && sessions.length ? await db().select().from(schema.selections).where(inArray(schema.selections.sessionId, sessions.map((s) => s.id))) : [];
  const counts = events.reduce<Record<string, number>>((m, e) => ((m[e.type] = (m[e.type] ?? 0) + 1), m), {});

  return (
    <>
      <PageTitle title={`Participant ${id.slice(0, 8)}`} sub={`${p.cohort} · ${p.status} · stage ${p.stage}`} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Record">
          <dl className="grid grid-cols-[150px_1fr] gap-y-1.5 text-sm">
            <dt className="text-ink-3">Started</dt><dd>{fmtDate(p.createdAt)}</dd>
            <dt className="text-ink-3">Consent</dt><dd>{consent ? `${consent.decision} · ${consent.consentVersion} · ${fmtDate(consent.createdAt)} · transcript retention ${consent.optionalTranscriptRetention ? "yes" : "no"}` : "—"}</dd>
            <dt className="text-ink-3">Sequence</dt><dd>{assignment ? `${assignment.sequence} (slot ${assignment.slot}, block ${assignment.block}) · ${assignment.firstCondition}/${assignment.firstTask} → ${assignment.secondCondition}/${assignment.secondTask}` : "Not assigned"}</dd>
            <dt className="text-ink-3">Completed</dt><dd>{fmtDate(p.completedAt)}</dd>
            <dt className="text-ink-3">Source</dt><dd>{p.source}{p.campaign ? ` · ${p.campaign}` : ""}</dd>
            <dt className="text-ink-3">Device</dt><dd>{[p.deviceCategory, p.osFamily, p.browserFamily, p.viewportCategory].filter(Boolean).join(" · ")}</dd>
            <dt className="text-ink-3">Baseline</dt><dd>{baseline ? Object.entries(baseline.answers as Record<string, unknown>).map(([k, v]) => `${k}: ${v}`).join(" · ") : "—"}</dd>
          </dl>
        </Panel>
        <Panel title="Sessions">
          {sessions.length ? (
            <table className="lab-table tabular"><thead><tr><th>Period</th><th>Condition</th><th>Task</th><th>Messages</th><th>Decided</th><th>Questionnaire</th></tr></thead>
              <tbody>{sessions.map((s) => (
                <tr key={s.id}><td>{s.period}</td><td>{s.condition}</td><td>{s.taskId}</td><td>{s.participantMessageCount}</td><td>{fmtDate(s.decidedAt)}</td><td>{s.questionnaireCompletedAt ? "done" : "—"}</td></tr>
              ))}</tbody></table>
          ) : <p className="text-sm text-ink-3">No sessions yet.</p>}
          <div className="mt-4">
            {unblinded ? (
              <ul className="text-sm">{sessions.map((s) => { const x = sels.find((y) => y.sessionId === s.id); return <li key={s.id}>Period {s.period}: {x ? (x.noSelection ? "chose none" : `${x.productId} (₹${x.priceInr})${x.wasRecommended ? " · recommended" : ""}`) : "—"}</li>; })}</ul>
            ) : <Blinded what="Product selections and questionnaire values" />}
          </div>
        </Panel>
        <Panel title="Data quality">
          {flags.length ? (
            <ul className="space-y-3 text-sm">{flags.map((f) => {
              const d = decisions.filter((x) => x.rule === f.rule).at(-1);
              return (
                <li key={f.id} className="rounded-[10px] border border-line p-3">
                  <p><Badge tone={f.severity === "PREREGISTERED_EXCLUSION" ? "danger" : "warn"}>{f.severity}</Badge> <span className="font-semibold">{f.rule}</span></p>
                  <p className="mt-1 text-ink-2">{QUALITY_RULES[f.rule as keyof typeof QUALITY_RULES]?.text}</p>
                  {d ? <p className="mt-2">Decision: <strong>{d.decision}</strong> — {d.rationale}</p> : (
                    <div className="mt-3"><ActionForm path="/api/lab/exclusion" submit="Record decision" extra={{ participantId: id, rule: f.rule }}
                      fields={[{ name: "decision", label: "Decision", type: "select", options: f.severity === "PREREGISTERED_EXCLUSION" ? ["EXCLUDE", "RETAIN"] : ["RETAIN"] }, { name: "rationale", label: "Rationale (required)", type: "textarea" }]} /></div>
                  )}
                </li>
              );
            })}</ul>
          ) : <p className="text-sm text-ink-3">No flags.</p>}
          {errors.length > 0 && <p className="mt-3 text-sm text-ink-3">{errors.length} technical error(s): {errors.map((e) => e.errorClass).join(", ")}</p>}
        </Panel>
        <Panel title="Timeline" note="Server-authoritative events are marked S; browser-observed events C.">
          <p className="mb-3 text-sm text-ink-3">{Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(" · ")}</p>
          <ol className="max-h-[420px] space-y-1 overflow-y-auto text-xs">
            {events.map((e, i) => <li key={i} className="flex gap-2"><span className="tabular w-36 shrink-0 text-ink-3">{fmtDate(e.at)}</span><span className="w-4 text-ink-3">{e.origin === "SERVER" ? "S" : "C"}</span><span>{e.type}</span></li>)}
          </ol>
        </Panel>
      </div>
    </>
  );
}
