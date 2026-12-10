import { protocolView, ETHICS_STATUSES } from "@/lib/server/lab";
import { TRANSITIONS, transitionBlockers, type LifecycleState } from "@/lib/lifecycle";
import { qualityReviewComplete } from "@/lib/server/lab";
import { RESEARCH_QUESTIONS, HYPOTHESES } from "@/lib/protocol";
import { PageTitle, Panel, Badge, fmtDate } from "@/components/lab/ui";
import { ActionButton, ActionForm, PreviewLink } from "@/components/lab/Actions";

export const metadata = { title: "Protocol & lifecycle" };
const STATEMENT = "I have reviewed this configuration, the consent text and the instruments, and approve them for use.";

export default async function Protocol() {
  const v = await protocolView();
  const exp = v.exp;
  const active = v.versions.find((x) => x.id === exp.activeConfigVersionId);
  const qc = await qualityReviewComplete();
  const next = TRANSITIONS[exp.lifecycleState as LifecycleState];
  const content = (active?.content ?? {}) as Record<string, unknown>;
  return (
    <>
      <PageTitle title="Protocol & lifecycle" sub="Every change here is authenticated and written to the audit log." />
      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="Lifecycle">
          <p className="text-sm">Current state: <Badge tone="accent">{exp.lifecycleState}</Badge> {exp.enrolmentPaused && <Badge tone="warn">enrolment paused</Badge>}</p>
          <ul className="mt-4 space-y-4">
            {next.map((to) => {
              const blockers = transitionBlockers(exp.lifecycleState as LifecycleState, to, { ethicsStatus: exp.ethicsStatus, configApproved: v.approved, preregistrationUrl: exp.preregistrationUrl, qualityReviewComplete: qc });
              return (
                <li key={to} className="rounded-[12px] border border-line p-3">
                  <p className="text-sm font-semibold">Move to {to}</p>
                  {blockers.length ? <ul className="mt-1 list-disc pl-5 text-sm text-ink-3">{blockers.map((b) => <li key={b}>{b}</li>)}</ul> : (
                    <div className="mt-2"><ActionForm path="/api/lab/lifecycle" submit={`Move to ${to}`} extra={{ to }} confirm={`Move the experiment to ${to}?`} fields={[{ name: "reason", label: "Reason (recorded in the audit log)", type: "text" }]} /></div>
                  )}
                </li>
              );
            })}
            {!next.length && <li className="text-sm text-ink-3">Final state.</li>}
          </ul>
          {(exp.lifecycleState === "LIVE_COLLECTION" || exp.lifecycleState === "PILOT") && (
            <div className="mt-4 flex gap-2">
              <ActionButton path="/api/lab/pause" body={{ paused: !exp.enrolmentPaused }} label={exp.enrolmentPaused ? "Resume enrolment" : "Pause new enrolment"} confirm="Active participants can always finish. Continue?" />
            </div>
          )}
        </Panel>

        <Panel title="Ethics and preregistration" note="Record only decisions you actually hold in writing. The platform cannot verify them; your attestation is logged with your account.">
          <p className="text-sm">Ethics: <Badge tone={exp.ethicsStatus === "APPROVED" || exp.ethicsStatus === "EXEMPT_DETERMINED" ? "ok" : "warn"}>{exp.ethicsStatus}</Badge> {exp.ethicsReference && <span className="text-ink-3">· {exp.ethicsReference}</span>}</p>
          <div className="mt-3"><ActionForm path="/api/lab/ethics" submit="Record ethics status" extra={{ attest: true }} confirm="I confirm this reflects a written decision I hold, or, for SELF_ASSESSED_NO_COMMITTEE, a documented self-assessment that we stand behind."
            fields={[{ name: "status", label: "Status", type: "select", options: [...ETHICS_STATUSES], defaultValue: exp.ethicsStatus }, { name: "reference", label: "Reviewing body and reference / letter ID", type: "text", defaultValue: exp.ethicsReference ?? "" }]} /></div>
          <p className="mt-6 text-sm">Preregistration: {exp.preregistrationUrl ? <a className="underline underline-offset-4" href={exp.preregistrationUrl}>{exp.preregistrationUrl}</a> : <Badge tone="warn">not recorded</Badge>}</p>
          <div className="mt-3"><ActionForm path="/api/lab/prereg" submit="Record preregistration" fields={[{ name: "url", label: "OSF or AsPredicted URL", type: "url", placeholder: "https://osf.io/…" }]} /></div>
        </Panel>

        <Panel title="Experiment configuration" note="Approval is per researcher. Recruitment needs both approvals. Changing code creates a new version that needs fresh approval; after collection opens the configuration is locked.">
          <p className="text-sm">Active version <span className="kbd">{exp.activeConfigVersionId ?? "—"}</span> <Badge tone={v.approved ? "ok" : "warn"}>{active?.status ?? "—"}</Badge></p>
          <p className="mt-2 text-sm text-ink-3">Approvals: {v.approvals.length ? v.approvals.map((a) => `${a.name} (${fmtDate(a.createdAt)})`).join(", ") : "none yet"}</p>
          <details className="mt-3"><summary className="cursor-pointer text-sm font-semibold">View configuration JSON</summary><pre className="mt-2 max-h-80 overflow-auto rounded-[10px] bg-sunken p-3 text-[11px]">{JSON.stringify(content, null, 2)}</pre></details>
          <div className="mt-4"><ActionButton path="/api/lab/approve" body={{ statement: STATEMENT }} label="Approve this configuration" tone="primary" confirm={STATEMENT} /></div>
        </Panel>

        <Panel title="Research questions and hypotheses">
          <ol className="space-y-2 text-sm">{RESEARCH_QUESTIONS.map((q) => <li key={q}>{q}</li>)}</ol>
          <ul className="mt-4 space-y-2 text-sm">{HYPOTHESES.map((h) => <li key={h.id}><strong>{h.id}.</strong> {h.text}</li>)}</ul>
        </Panel>

        <Panel title="Targets" note="Locked once collection opens.">
          <p className="mb-3 text-sm">Main target {exp.mainTarget} valid completions · hard cap {exp.mainHardCap} · pilot {exp.pilotTarget}</p>
          <ActionForm path="/api/lab/targets" submit="Save targets" fields={[{ name: "main", label: "Main target", type: "number", defaultValue: exp.mainTarget }, { name: "hardCap", label: "Hard cap (completed + active)", type: "number", defaultValue: exp.mainHardCap }, { name: "pilot", label: "Pilot target", type: "number", defaultValue: exp.pilotTarget }]} />
        </Panel>

        <Panel title="Review the participant experience" note="Preview links enrol into the INTERNAL_TEST cohort, which is never analysed or exported with the main data. The live LLM is used, so previews consume a little daily quota.">
          <PreviewLink />
          <div className="mt-6 border-t border-line pt-4">
            <p className="mb-2 text-sm text-ink-2">Delete all INTERNAL_TEST and SYNTHETIC records (main and pilot data are never touched).</p>
            <ActionButton path="/api/lab/purge" body={{ confirm: "DELETE TEST DATA" }} label="Delete test data" tone="danger" confirm="Delete all internal-test and synthetic participants?" />
          </div>
        </Panel>

        <Panel title="Protocol deviations">
          <ul className="mb-4 space-y-2 text-sm">{v.deviations.length ? v.deviations.map((d) => <li key={d.id}><span className="text-ink-3">{fmtDate(d.createdAt)}</span> — {d.description} <em className="text-ink-3">Impact: {d.impact}</em></li>) : <li className="text-ink-3">None recorded.</li>}</ul>
          <ActionForm path="/api/lab/deviation" submit="Record deviation" fields={[{ name: "description", label: "What deviated from the protocol", type: "textarea" }, { name: "impact", label: "Expected impact", type: "text" }]} />
        </Panel>

        <Panel title="Lifecycle history">
          <ul className="space-y-1.5 text-sm">{v.transitions.length ? v.transitions.map((t) => <li key={t.id}><span className="text-ink-3">{fmtDate(t.createdAt)}</span> · {t.fromState} → <strong>{t.toState}</strong> — {t.reason}</li>) : <li className="text-ink-3">No transitions yet (initial state APPROVAL_PENDING).</li>}</ul>
        </Panel>
      </div>
    </>
  );
}
