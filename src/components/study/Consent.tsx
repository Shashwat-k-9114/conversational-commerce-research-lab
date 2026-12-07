"use client";
import { useState } from "react";
import { CONSENT_STATEMENTS, INFO_SECTIONS, OPTIONAL_RETENTION_TEXT } from "@/lib/consent";
import { api, store } from "./client";

export function Consent({ onDone }: { onDone: () => void }) {
  const [acks, setAcks] = useState<Record<string, boolean>>({});
  const [retain, setRetain] = useState(false);
  const [busy, setBusy] = useState<null | "AGREED" | "DECLINED">(null);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const allChecked = CONSENT_STATEMENTS.every((s) => acks[s.key]);

  async function decide(decision: "AGREED" | "DECLINED") {
    setBusy(decision); setError(null);
    try {
      const r = await api<{ withdrawalCode: string | null }>("/api/p/consent", { decision, acknowledgements: acks, transcriptRetention: retain });
      if (r.withdrawalCode) { store("cclab_withdrawal_code", r.withdrawalCode); setCode(r.withdrawalCode); }
      else onDone();
    } catch (e) { setError((e as Error).message); } finally { setBusy(null); }
  }

  if (code) {
    return (
      <section className="mx-auto max-w-[620px] px-5 py-8 enter">
        <h1 className="text-2xl font-semibold">Your private withdrawal code</h1>
        <p className="mt-2 text-ink-2">If you change your mind later, you can use this code on the “Withdraw” page to delete your answers. It is not linked to your name. We will show it again at the end.</p>
        <p className="mt-5 rounded-[14px] border border-line-strong bg-surface p-5 text-center font-mono text-2xl font-semibold tracking-[0.12em]" aria-label={`Withdrawal code ${code.split("").join(" ")}`}>{code}</p>
        <button className="btn btn-secondary mt-3 w-full" onClick={() => navigator.clipboard?.writeText(code).catch(() => {})}>Copy code</button>
        <button className="btn btn-primary btn-block mt-6" onClick={onDone}>Continue</button>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-[620px] px-5 py-8 enter">
      <p className="text-sm font-semibold text-accent">Participant information and consent</p>
      <h1 className="mt-1 text-2xl font-semibold">Please read before deciding</h1>
      <div className="mt-6 space-y-2">
        {INFO_SECTIONS.map((s, i) => (
          <details key={s.title} className="card group p-0" open={i < 3}>
            <summary className="flex min-h-[52px] cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 font-semibold">
              {s.title}
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" className="shrink-0 transition-transform group-open:rotate-180"><path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" /></svg>
            </summary>
            <div className="space-y-2 px-4 pb-4 text-[15px] text-ink-2">{s.body.map((b) => <p key={b.slice(0, 24)}>{b}</p>)}</div>
          </details>
        ))}
      </div>

      <fieldset className="mt-8">
        <legend className="text-lg font-semibold">Consent</legend>
        <p className="hint mt-1">To take part, please confirm each statement.</p>
        <div className="mt-3 space-y-2">
          {CONSENT_STATEMENTS.map((s) => (
            <label key={s.key} className="option items-start">
              <input type="checkbox" className="mt-0.5" checked={Boolean(acks[s.key])} onChange={(e) => setAcks((a) => ({ ...a, [s.key]: e.target.checked }))} />
              <span className="text-[15px]">{s.text}</span>
            </label>
          ))}
        </div>
        <label className="option mt-4 items-start border-dashed">
          <input type="checkbox" className="mt-0.5" checked={retain} onChange={(e) => setRetain(e.target.checked)} />
          <span className="text-[15px] text-ink-2">{OPTIONAL_RETENTION_TEXT}</span>
        </label>
      </fieldset>

      {error && <p className="notice notice-danger mt-5" role="alert">{error}</p>}
      <div className="sticky bottom-0 -mx-5 mt-8 grid gap-2 border-t border-line bg-paper px-5 py-3 safe-bottom sm:grid-cols-[1fr_auto]">
        <button className="btn btn-primary" disabled={!allChecked || busy !== null} onClick={() => decide("AGREED")}>{busy === "AGREED" ? "Saving…" : "I agree to take part"}</button>
        <button className="btn btn-quiet" disabled={busy !== null} onClick={() => decide("DECLINED")}>I do not want to take part</button>
      </div>
    </section>
  );
}
