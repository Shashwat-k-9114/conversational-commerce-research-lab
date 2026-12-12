"use client";
import { useCallback, useEffect, useState } from "react";
import { Wordmark } from "@/components/Brand";
import { api, ApiError, flush, store, track } from "./client";
import { Eligibility } from "./Eligibility";
import { Consent } from "./Consent";
import { Baseline } from "./Baseline";
import { Shop, type ShopState } from "./Shop";
import { Questionnaire, type QState } from "./Questionnaire";
import { Debrief, EndScreen } from "./Debrief";
import { WithdrawDialog } from "./WithdrawDialog";

type State =
  | { stage: "NEW"; cohort?: undefined }
  | { stage: "ELIGIBILITY" | "CONSENT" | "BASELINE" | "WAITLIST" | "INELIGIBLE" | "DECLINED"; cohort?: string }
  | ({ stage: "TASK_1" | "TASK_2"; cohort?: string } & ShopState)
  | ({ stage: "QUESTIONNAIRE_1" | "QUESTIONNAIRE_2" | "FINAL"; cohort?: string } & QState)
  | { stage: "COMPLETE"; completionCode: string | null; cohort?: string };

const STEPS = ["CONSENT", "BASELINE", "TASK_1", "QUESTIONNAIRE_1", "TASK_2", "QUESTIONNAIRE_2", "FINAL", "COMPLETE"];

export function StudyApp({ source, campaign, preview }: { source?: string; campaign?: string; preview?: string }) {
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [withdrawOpen, setWithdrawOpen] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const s = await api<State>("/api/p/state", undefined, { retries: 2 });
      setState(s);
      setError(null);
      if (s.stage !== "NEW") track("page_view", { stage: s.stage }); // no session yet: nothing to record
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) setState({ stage: "NEW" });
      else setError(e instanceof Error ? e.message : "Something went wrong.");
    }
  }, []);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch; state is set after the network response
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => { window.scrollTo({ top: 0 }); void flush(); }, [state?.stage]);

  const stepIndex = state ? STEPS.indexOf(state.stage) : -1;
  const inStudy = state && !["NEW", "INELIGIBLE", "DECLINED", "COMPLETE"].includes(state.stage);
  const isTask = state?.stage === "TASK_1" || state?.stage === "TASK_2";

  return (
    <div className="min-h-dvh">
      {!isTask && (
        <header className="safe-top sticky top-0 z-30 border-b border-line bg-paper/95 backdrop-blur-sm">
          <div className="mx-auto flex h-14 max-w-[720px] items-center justify-between px-5">
            <Wordmark compact />
            {inStudy && <button className="btn btn-quiet text-sm" onClick={() => setWithdrawOpen(true)}>Withdraw</button>}
          </div>
          {stepIndex >= 0 && (
            <div className="mx-auto max-w-[720px] px-5 pb-2">
              <div className="progress" role="progressbar" aria-label="Study progress" aria-valuemin={0} aria-valuemax={STEPS.length - 1} aria-valuenow={stepIndex}>
                <i style={{ width: `${(stepIndex / (STEPS.length - 1)) * 100}%` }} />
              </div>
            </div>
          )}
        </header>
      )}
      {state?.cohort && (
        <p className="bg-warn-soft px-4 py-1.5 text-center text-xs font-medium text-warn">Researcher preview — stored as test data only</p>
      )}

      <main id="main">
        {error && (
          <div className="mx-auto max-w-[720px] px-5 pt-8">
            <p className="notice notice-danger" role="alert">{error}</p>
            <button className="btn btn-secondary mt-4" onClick={() => void refresh()}>Try again</button>
          </div>
        )}
        {!state && !error && <Loading />}
        {state?.stage === "NEW" && <Eligibility source={source} campaign={campaign} preview={preview} onDone={refresh} />}
        {state?.stage === "CONSENT" && <Consent onDone={refresh} />}
        {state?.stage === "BASELINE" && <Baseline onDone={refresh} />}
        {state?.stage === "WAITLIST" && <Waitlist onRetry={refresh} />}
        {isTask && <Shop key={state.stage} state={state as ShopState} onDone={refresh} onWithdraw={() => setWithdrawOpen(true)} />}
        {(state?.stage === "QUESTIONNAIRE_1" || state?.stage === "QUESTIONNAIRE_2" || state?.stage === "FINAL") && (
          <Questionnaire key={state.stage} state={state as QState} stage={state.stage} onDone={refresh} />
        )}
        {state?.stage === "COMPLETE" && <Debrief completionCode={state.completionCode} withdrawalCode={store<string>("cclab_withdrawal_code")} />}
        {state?.stage === "INELIGIBLE" && <EndScreen title="Thank you for your interest" body="Based on your answers, this study is not a fit for you, so no further information will be collected. You can close this page." />}
        {state?.stage === "DECLINED" && <EndScreen title="No problem" body="You chose not to take part, so no further information will be collected. Thank you for considering the study. You can close this page." />}
      </main>
      <WithdrawDialog open={withdrawOpen} onClose={() => setWithdrawOpen(false)} />
    </div>
  );
}

function Loading() {
  return (
    <div className="mx-auto max-w-[720px] space-y-3 px-5 pt-10" aria-busy="true" aria-label="Loading">
      <div className="skeleton h-7 w-2/3" />
      <div className="skeleton h-4 w-full" />
      <div className="skeleton h-4 w-5/6" />
      <div className="skeleton mt-6 h-12 w-full" />
    </div>
  );
}

function Waitlist({ onRetry }: { onRetry: () => void }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <section className="mx-auto max-w-[620px] px-5 py-10 enter">
      <h1 className="text-2xl font-semibold">The study is at capacity right now</h1>
      <p className="mt-3 text-ink-2">To keep the experience reliable, we limit how many people can take part each day. Your answers so far are saved. Please try again later today or tomorrow from this same browser.</p>
      {msg && <p className="notice notice-info mt-4">{msg}</p>}
      <button className="btn btn-primary mt-6" disabled={busy} onClick={async () => {
        setBusy(true);
        try { const r = await api<{ stage: string }>("/api/p/baseline", { retry: true }); if (r.stage === "WAITLIST") setMsg("Still at capacity. Please try again a little later."); else onRetry(); }
        catch (e) { setMsg((e as Error).message); } finally { setBusy(false); }
      }}>Try again</button>
    </section>
  );
}
