"use client";
import { useState } from "react";
import { api, store } from "./client";

const QUESTIONS = [
  { key: "isAdult", text: "Are you 18 years of age or older?" },
  { key: "understandsEnglish", text: "Can you comfortably read and write in English?" },
  { key: "shoppedOnlineLast12m", text: "Have you bought something online in the past 12 months?" },
  { key: "previouslyParticipated", text: "Have you taken part in this study before?" },
] as const;

type Key = (typeof QUESTIONS)[number]["key"];

export function Eligibility({ source, campaign, preview, onDone }: { source?: string; campaign?: string; preview?: string; onDone: () => void }) {
  const prior = store<boolean>("cclab_completed_before") === true;
  const [answers, setAnswers] = useState<Partial<Record<Key, boolean>>>(prior ? { previouslyParticipated: true } : {});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const complete = QUESTIONS.every((q) => typeof answers[q.key] === "boolean");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!complete) return;
    setBusy(true); setError(null);
    try {
      await api("/api/p/start", {
        eligibility: answers,
        client: { viewportWidth: window.innerWidth, utcOffsetMinutes: new Date().getTimezoneOffset(), language: navigator.language },
        source, campaign, preview,
      });
      onDone();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mx-auto max-w-[620px] px-5 py-8 enter">
      <p className="text-sm font-semibold text-accent">Before you start</p>
      <h1 className="mt-1 text-2xl font-semibold">A few quick checks</h1>
      <p className="mt-2 text-ink-2">These confirm the study is suitable for you. We do not ask for your date of birth or any documents.</p>
      <div className="mt-6 space-y-5">
        {QUESTIONS.map((q) => (
          <fieldset key={q.key}>
            <legend className="label">{q.text}</legend>
            <div className="grid grid-cols-2 gap-2">
              {[true, false].map((v) => (
                <label key={String(v)} className="option">
                  <input type="radio" name={q.key} checked={answers[q.key] === v} onChange={() => setAnswers((a) => ({ ...a, [q.key]: v }))} />
                  <span className="font-medium">{v ? "Yes" : "No"}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
      {error && <p className="notice notice-danger mt-5" role="alert">{error}</p>}
      <div className="sticky bottom-0 -mx-5 mt-8 border-t border-line bg-paper px-5 py-3 safe-bottom">
        <button className="btn btn-primary btn-block" disabled={!complete || busy}>{busy ? "Checking…" : "Continue"}</button>
      </div>
    </form>
  );
}
