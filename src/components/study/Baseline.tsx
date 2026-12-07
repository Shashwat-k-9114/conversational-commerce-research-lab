"use client";
import { useState } from "react";
import { AGE_BRACKETS, COUNTRIES, FREQ, GENDERS, INDIA_REGIONS } from "@/lib/questionnaire";
import { api } from "./client";

const FREQ_LABEL: Record<(typeof FREQ)[number], string> = { never: "Never", less_than_monthly: "Less than monthly", monthly: "About monthly", weekly: "About weekly", daily: "Daily or almost daily" };
const GENDER_LABEL: Record<(typeof GENDERS)[number], string> = { woman: "Woman", man: "Man", non_binary: "Non-binary", self_describe: "Another gender", prefer_not: "Prefer not to say" };

type A = Record<string, string | number | undefined>;

export function Baseline({ onDone }: { onDone: () => void }) {
  const [a, setA] = useState<A>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: string, v: string | number | undefined) => setA((x) => ({ ...x, [k]: v }));
  const required = ["ageBracket", "country", "onlineShoppingFreq", "chatbotUseFreq", "genAiUseFreq", "aiFamiliarity", "techConfidence"];
  const ready = required.every((k) => a[k] !== undefined);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    const body = Object.fromEntries(Object.entries(a).filter(([k, v]) => v !== undefined && !(k === "region" && a.country !== "India")));
    try { await api("/api/p/baseline", body); onDone(); }
    catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }

  const Select = ({ k, label, options, optional = false }: { k: string; label: string; options: [string, string][]; optional?: boolean }) => (
    <div>
      <label htmlFor={k} className="label">{label}{optional && <span className="font-normal text-ink-3"> (optional)</span>}</label>
      <select id={k} className="field" value={(a[k] as string) ?? ""} onChange={(e) => set(k, e.target.value || undefined)}>
        <option value="">{optional ? "Prefer not to say" : "Select…"}</option>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </div>
  );

  const Seven = ({ k, label, low, high }: { k: string; label: string; low: string; high: string }) => (
    <fieldset>
      <legend className="label">{label}</legend>
      <div className="scale" role="radiogroup">
        {[1, 2, 3, 4, 5, 6, 7].map((n) => (
          <label key={n}><input type="radio" name={k} checked={a[k] === n} onChange={() => set(k, n)} aria-label={`${n}${n === 1 ? ` (${low})` : n === 7 ? ` (${high})` : ""}`} /><span>{n}</span></label>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-xs text-ink-3"><span>{low}</span><span>{high}</span></div>
    </fieldset>
  );

  const freq = Object.entries(FREQ_LABEL) as [string, string][];
  return (
    <form onSubmit={submit} className="mx-auto max-w-[620px] px-5 py-8 enter">
      <p className="text-sm font-semibold text-accent">About you · 1 minute</p>
      <h1 className="mt-1 text-2xl font-semibold">A little background</h1>
      <p className="mt-2 text-ink-2">These help us describe who took part. Optional questions can be skipped.</p>
      <div className="mt-6 space-y-5">
        {Select({ k: "ageBracket", label: "Age range", options: AGE_BRACKETS.map((x) => [x, x]) })}
        {Select({ k: "gender", label: "Gender", options: Object.entries(GENDER_LABEL), optional: true })}
        {Select({ k: "country", label: "Country you live in", options: COUNTRIES.map((x) => [x, x]) })}
        {a.country === "India" && Select({ k: "region", label: "Region of India", options: INDIA_REGIONS.map((x) => [x, x]), optional: true })}
        {Select({ k: "onlineShoppingFreq", label: "How often do you shop online?", options: freq })}
        {Select({ k: "chatbotUseFreq", label: "How often do you use chatbots on shopping or service websites?", options: freq })}
        {Select({ k: "genAiUseFreq", label: "How often do you use AI tools such as ChatGPT, Gemini or Claude?", options: freq })}
        {Seven({ k: "aiFamiliarity", label: "How familiar are you with artificial intelligence?", low: "Not at all", high: "Very familiar" })}
        {Seven({ k: "techConfidence", label: "How confident do you feel using new technology?", low: "Not at all", high: "Very confident" })}
      </div>
      {error && <p className="notice notice-danger mt-5" role="alert">{error}</p>}
      <div className="sticky bottom-0 -mx-5 mt-8 border-t border-line bg-paper px-5 py-3 safe-bottom">
        <button className="btn btn-primary btn-block" disabled={!ready || busy}>{busy ? "Saving…" : "Continue to the first task"}</button>
      </div>
    </form>
  );
}
