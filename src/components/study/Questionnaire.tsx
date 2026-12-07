"use client";
import { useMemo, useState } from "react";
import type { Item } from "@/lib/questionnaire";
import { api, store } from "./client";

export interface QState { period?: 1 | 2; questionnaire: { block: "POST_TASK" | "FINAL"; version: string; items: Item[] }; category?: string }

const PAGE_SIZE = 5;

export function Questionnaire({ state, stage, onDone }: { state: QState; stage: string; onDone: () => void }) {
  const items = state.questionnaire.items;
  const pages = useMemo(() => {
    const out: Item[][] = [];
    for (let i = 0; i < items.length; i += PAGE_SIZE) out.push(items.slice(i, i + PAGE_SIZE));
    return out;
  }, [items]);
  const draftKey = `cclab_q_${stage}`;
  const [answers, setAnswers] = useState<Record<string, number | string>>(() => store(draftKey) ?? {});
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = (id: string, v: number | string) => setAnswers((a) => { const n = { ...a, [id]: v }; store(draftKey, n); return n; });
  const current = pages[page] ?? [];
  const pageDone = current.every((i) => !i.required || answers[i.id] !== undefined);
  const last = page === pages.length - 1;
  const final = state.questionnaire.block === "FINAL";

  async function next() {
    setError(null);
    if (!pageDone) { setError("Please answer each question on this page."); return; }
    if (!last) { setPage((p) => p + 1); window.scrollTo({ top: 0, behavior: "smooth" }); return; }
    setBusy(true);
    try {
      const payload = Object.fromEntries(items.map((i) => [i.id, answers[i.id] ?? null]));
      await api("/api/p/questionnaire", { answers: payload }, { retries: 2 });
      store(draftKey, null);
      onDone();
    } catch (e) { setError((e as Error).message); setBusy(false); }
  }

  return (
    <section className="mx-auto max-w-[680px] px-5 py-8 enter">
      <p className="text-sm font-semibold text-accent">{final ? "Final questions" : `About the assistant in task ${state.period}`}</p>
      <h1 className="mt-1 text-xl font-semibold sm:text-2xl">
        {final ? "Thinking about both tasks…" : page === 0 ? `How do you feel about the shopping assistant you just used for ${state.category}?` : "A few more"}
      </h1>
      {!final && page === 0 && <p className="mt-2 text-ink-2">Answer from your own experience in this task. There are no right or wrong answers.</p>}
      <p className="mt-3 text-sm text-ink-3">Page {page + 1} of {pages.length}</p>

      <div className="mt-6 space-y-7">
        {current.map((item) => (
          <fieldset key={item.id} className="enter">
            <legend className="mb-3 text-[16px] font-medium leading-snug">{item.text}</legend>
            {item.kind === "likert" && (
              <>
                <div className="scale" role="radiogroup" aria-label={item.text}>
                  {Array.from({ length: item.scale.max - item.scale.min + 1 }, (_, k) => item.scale.min + k).map((n) => (
                    <label key={n}>
                      <input type="radio" name={item.id} checked={answers[item.id] === n} onChange={() => set(item.id, n)} aria-label={`${n}${item.scale.anchors[n] ? ` – ${item.scale.anchors[n]}` : ""}`} />
                      <span>{n}</span>
                    </label>
                  ))}
                </div>
                <div className="mt-1.5 grid grid-cols-3 text-xs text-ink-3">
                  <span>{item.scale.anchors[item.scale.min]}</span>
                  <span className="text-center">{item.scale.anchors[Math.round((item.scale.min + item.scale.max) / 2)] ?? ""}</span>
                  <span className="text-right">{item.scale.anchors[item.scale.max]}</span>
                </div>
              </>
            )}
            {item.kind === "choice" && (
              <div className="space-y-2" role="radiogroup">
                {item.options.map((o) => (
                  <label key={o.value} className="option"><input type="radio" name={item.id} checked={answers[item.id] === o.value} onChange={() => set(item.id, o.value)} /><span>{o.label}</span></label>
                ))}
              </div>
            )}
            {item.kind === "text" && (
              <>
                <textarea className="field min-h-[110px]" maxLength={item.maxLength} value={(answers[item.id] as string) ?? ""} onChange={(e) => set(item.id, e.target.value)} aria-label={item.text} />
                <p className="mt-1 text-right text-xs text-ink-3 tabular">{String(answers[item.id] ?? "").length}/{item.maxLength}</p>
              </>
            )}
          </fieldset>
        ))}
      </div>

      {error && <p className="notice notice-danger mt-6" role="alert">{error}</p>}
      <div className="sticky bottom-0 -mx-5 mt-8 grid grid-cols-[auto_1fr] gap-2 border-t border-line bg-paper px-5 py-3 safe-bottom">
        <button className="btn btn-secondary" disabled={page === 0 || busy} onClick={() => setPage((p) => p - 1)}>Back</button>
        <button className="btn btn-primary" disabled={busy} onClick={next}>{busy ? "Saving…" : last ? (final ? "Finish" : stage === "QUESTIONNAIRE_1" ? "Continue to task 2" : "Continue") : "Next"}</button>
      </div>
    </section>
  );
}
