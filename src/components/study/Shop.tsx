"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { AssistantMark } from "@/components/Brand";
import { ProductArt } from "./ProductArt";
import { api, ApiError, inr, store, track, uuid } from "./client";

export interface Product {
  id: string; name: string; brand: string; priceInr: number; batteryHours: number; weightGrams: number; waterResistance: string;
  bluetooth: string; features: string[]; bestFor: string[]; pros: string[]; cons: string[]; warrantyMonths: number; summary: string;
  art: { tone: string; variant: number };
}
export interface ShopState {
  stage: "TASK_1" | "TASK_2";
  period: 1 | 2;
  task: { id: string; category: string; categoryPlural: string; brief: string; needs: string[]; budgetInr: number };
  products: Product[];
  limits: { maxParticipantMessages: number; maxMessageChars: number; remaining: number };
}
interface Turn { role: "participant" | "assistant"; text: string; productIds?: string[]; error?: boolean }

/** Frozen display order (same index pattern for both catalogues so position effects mirror across tasks). */
const DISPLAY_ORDER = [3, 8, 5, 0, 9, 6, 1, 7, 2, 4];

export function Shop({ state, onDone, onWithdraw }: { state: ShopState; onDone: () => void; onWithdraw: () => void }) {
  const kind = state.task.id === "T1_HEADPHONES" ? "headphones" : "speaker";
  const byId = useMemo(() => new Map(state.products.map((p) => [p.id, p])), [state.products]);
  const ordered = useMemo(() => DISPLAY_ORDER.map((i) => state.products[i]).filter(Boolean) as Product[], [state.products]);

  const [briefOpen, setBriefOpen] = useState(() => !store<boolean>(`cclab_brief_seen_${state.period}`));
  const [query, setQuery] = useState("");
  const [maxPrice, setMaxPrice] = useState<number | null>(null);
  const [feature, setFeature] = useState("");
  const [sort, setSort] = useState<"recommended_order" | "price_asc" | "price_desc" | "battery_desc">("recommended_order");
  const [detail, setDetail] = useState<Product | null>(null);
  const [compare, setCompare] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [choice, setChoice] = useState<string | null>(() => store<string | null>(`cclab_choice_${state.period}`) ?? null);
  const [changes, setChanges] = useState(() => store<number>(`cclab_changes_${state.period}`) ?? 0);
  const [finishOpen, setFinishOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const detailOpenedAt = useRef<number>(0);
  const isDesktop = useIsDesktop();

  const features = useMemo(() => [...new Set(state.products.flatMap((p) => p.features))].sort(), [state.products]);
  const visible = useMemo(() => {
    let list = ordered.filter((p) => (maxPrice === null || p.priceInr <= maxPrice) && (!feature || p.features.includes(feature)));
    const q = query.trim().toLowerCase();
    if (q) list = list.filter((p) => [p.name, p.brand, p.summary, ...p.features, ...p.bestFor].join(" ").toLowerCase().includes(q));
    if (sort === "price_asc") list = [...list].sort((a, b) => a.priceInr - b.priceInr);
    if (sort === "price_desc") list = [...list].sort((a, b) => b.priceInr - a.priceInr);
    if (sort === "battery_desc") list = [...list].sort((a, b) => b.batteryHours - a.batteryHours);
    return list;
  }, [ordered, maxPrice, feature, query, sort]);

  // Impressions: once per distinct visible set (debounced).
  useEffect(() => {
    const t = setTimeout(() => track("product_impression", { productIds: visible.map((p) => p.id), surface: "list" }), 800);
    return () => clearTimeout(t);
  }, [visible]);
  useEffect(() => {
    const t = setTimeout(() => { if (query) track("search", { queryLength: query.length, results: visible.length }); }, 900);
    return () => clearTimeout(t);
  }, [query, visible.length]);
  useEffect(() => {
    const h = () => track("visibility", { state: document.visibilityState === "hidden" ? "hidden" : "visible" });
    document.addEventListener("visibilitychange", h);
    return () => document.removeEventListener("visibilitychange", h);
  }, []);

  function openDetail(p: Product, from: "list" | "chat" | "compare" | "basket") {
    track("product_detail_open", { productId: p.id, from });
    // eslint-disable-next-line react-hooks/purity -- runs in an event handler, not during render
    detailOpenedAt.current = Date.now();
    setDetail(p);
  }
  function closeDetail() {
    if (detail) track("product_detail_close", { productId: detail.id, dwellMs: Math.min(3_600_000, Date.now() - detailOpenedAt.current) });
    setDetail(null);
  }
  function choose(id: string | null) {
    if (id === choice) return;
    if (choice) track("basket_remove", { productId: choice });
    if (id) track("basket_add", { productId: id });
    setChoice(id); store(`cclab_choice_${state.period}`, id);
    const c = changes + 1; setChanges(c); store(`cclab_changes_${state.period}`, c);
  }
  function toggleCompare(id: string) {
    setCompare((c) => {
      if (c.includes(id)) { track("compare_remove", { productId: id }); return c.filter((x) => x !== id); }
      if (c.length >= 3) return c;
      track("compare_add", { productId: id });
      return [...c, id];
    });
  }

  const chosen = choice ? byId.get(choice) ?? null : null;

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[minmax(0,1fr)_400px]">
      <div className="min-w-0">
        <header className="safe-top sticky top-0 z-20 border-b border-line bg-paper/95 backdrop-blur-sm">
          <div className="mx-auto flex max-w-[860px] items-center gap-3 px-4 py-3 sm:px-6">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-accent">Task {state.period} of 2 · Study Store (fictional)</p>
              <button className="text-left text-[15px] font-semibold leading-snug underline-offset-4 hover:underline" onClick={() => setBriefOpen(true)}>
                Choose {state.task.categoryPlural} · up to <span className="tabular whitespace-nowrap">{inr(state.task.budgetInr)}</span>
              </button>
            </div>
            <button className="btn btn-quiet hidden text-sm md:inline-flex" onClick={onWithdraw}>Withdraw</button>
            <button className="btn btn-primary shrink-0" onClick={() => setFinishOpen(true)}>Finish task</button>
          </div>
          <div className="mx-auto max-w-[860px] space-y-2 px-4 pb-3 sm:flex sm:gap-2 sm:space-y-0 sm:px-6" role="group" aria-label="Search and filters">
            <input type="search" className="field h-10 min-h-10 py-1.5 text-[15px] sm:min-w-[180px] sm:flex-1" placeholder={`Search ${state.task.categoryPlural}`} aria-label="Search products" value={query} onChange={(e) => setQuery(e.target.value)} />
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
              <select className="field h-10 min-h-10 w-auto shrink-0 py-1.5 pr-8 text-[15px]" aria-label="Maximum price" value={maxPrice ?? ""} onChange={(e) => { const v = e.target.value ? Number(e.target.value) : null; setMaxPrice(v); track("filter_change", { filter: "maxPrice", value: String(v ?? "any") }); }}>
                <option value="">Any price</option><option value="3000">Up to ₹3,000</option><option value="4500">Up to ₹4,500</option><option value="6000">Up to ₹6,000</option>
              </select>
              <select className="field h-10 min-h-10 w-auto shrink-0 py-1.5 pr-8 text-[15px]" aria-label="Feature" value={feature} onChange={(e) => { setFeature(e.target.value); track("filter_change", { filter: "feature", value: e.target.value.slice(0, 40) || "any" }); }}>
                <option value="">Any feature</option>{features.map((f) => <option key={f} value={f}>{f}</option>)}
              </select>
              <select className="field h-10 min-h-10 w-auto shrink-0 py-1.5 pr-8 text-[15px]" aria-label="Sort" value={sort} onChange={(e) => { const v = e.target.value as typeof sort; setSort(v); track("sort_change", { sort: v }); }}>
                <option value="recommended_order">Featured</option><option value="price_asc">Price: low to high</option><option value="price_desc">Price: high to low</option><option value="battery_desc">Longest battery</option>
              </select>
            </div>
          </div>
        </header>

        <div className="mx-auto max-w-[860px] px-4 pb-40 pt-4 sm:px-6 lg:pb-16">
          {chosen && (
            <div className="card mb-4 flex items-center gap-3 p-3">
              <ProductArt kind={kind} tone={chosen.art.tone} variant={chosen.art.variant} className="h-12 w-16 shrink-0 rounded-lg" />
              <div className="min-w-0 flex-1"><p className="text-xs text-ink-3">Your current choice</p><p className="truncate font-semibold">{chosen.name} · <span className="tabular">{inr(chosen.priceInr)}</span></p></div>
              <button className="btn btn-quiet text-sm" onClick={() => choose(null)}>Remove</button>
            </div>
          )}
          <p className="mb-3 text-sm text-ink-3" aria-live="polite">{visible.length} of {state.products.length} products</p>
          {visible.length === 0 ? (
            <div className="card p-8 text-center"><p className="font-semibold">No products match</p><p className="mt-1 text-sm text-ink-3">Try a different search or remove a filter.</p>
              <button className="btn btn-secondary mt-4" onClick={() => { setQuery(""); setMaxPrice(null); setFeature(""); }}>Clear filters</button></div>
          ) : (
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {visible.map((p) => (
                <li key={p.id} className="card flex flex-col overflow-hidden">
                  <button className="text-left" onClick={() => openDetail(p, "list")} aria-label={`View details of ${p.name}`}>
                    <ProductArt kind={kind} tone={p.art.tone} variant={p.art.variant} className="block h-[120px] w-full" />
                  </button>
                  <div className="flex flex-1 flex-col p-3.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="font-semibold">{p.name}</h3>
                      <span className="tabular shrink-0 font-semibold">{inr(p.priceInr)}</span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-sm text-ink-2">{p.summary}</p>
                    <p className="mt-2 text-xs text-ink-3">{p.batteryHours} h battery · {p.weightGrams} g · {p.waterResistance === "None" ? "No water rating" : p.waterResistance}</p>
                    <div className="mt-3 flex items-center gap-2 pt-1">
                      <button className="btn btn-secondary h-10 min-h-10 flex-1 text-sm" onClick={() => openDetail(p, "list")}>Details</button>
                      <button className={`btn h-10 min-h-10 flex-1 text-sm ${choice === p.id ? "btn-primary" : "btn-secondary"}`} aria-pressed={choice === p.id} onClick={() => choose(choice === p.id ? null : p.id)}>
                        {choice === p.id ? "Chosen" : "Choose"}
                      </button>
                      <label className="flex h-10 cursor-pointer items-center gap-1.5 rounded-[10px] px-2 text-sm text-ink-2 hover:bg-sunken">
                        <input type="checkbox" className="h-4 w-4 accent-[var(--color-accent)]" checked={compare.includes(p.id)} disabled={!compare.includes(p.id) && compare.length >= 3} onChange={() => toggleCompare(p.id)} />
                        Compare
                      </label>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Assistant: right column on large screens, full-screen sheet on mobile */}
      {isDesktop && (
        <aside className="border-l border-line bg-surface" aria-label="Shopping assistant">
          <div className="sticky top-0 h-dvh"><Chat state={state} byId={byId} kind={kind} onView={(p) => openDetail(p, "chat")} onChoose={choose} choice={choice} /></div>
        </aside>
      )}
      {!isDesktop && chatOpen && (
        <div className="fixed inset-0 z-40 flex flex-col bg-surface sheet-enter" role="dialog" aria-modal="true" aria-label="Shopping assistant">
          <Chat state={state} byId={byId} kind={kind} onView={(p) => openDetail(p, "chat")} onChoose={choose} choice={choice} onClose={() => { setChatOpen(false); track("chat_panel", { state: "closed" }); }} />
        </div>
      )}

      {/* Mobile bottom action bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper px-4 pt-3 safe-bottom lg:hidden">
        {compare.length > 0 && (
          <button className="btn btn-secondary mb-2 w-full" onClick={() => { setCompareOpen(true); track("compare_open", { productIds: compare }); }}>Compare {compare.length} product{compare.length > 1 ? "s" : ""}</button>
        )}
        <button className="btn btn-primary w-full" onClick={() => { setChatOpen(true); track("chat_panel", { state: "open" }); }}>
          <AssistantMark size={22} /> Ask the shopping assistant
        </button>
      </div>
      {compare.length > 0 && (
        <div className="fixed bottom-6 left-1/2 z-30 hidden -translate-x-[calc(50%+200px)] lg:block">
          <button className="btn btn-primary shadow-[var(--shadow-raised)]" onClick={() => { setCompareOpen(true); track("compare_open", { productIds: compare }); }}>Compare {compare.length} selected</button>
        </div>
      )}

      {briefOpen && (
        <Sheet title={`Task ${state.period} of 2`} onClose={() => { setBriefOpen(false); store(`cclab_brief_seen_${state.period}`, true); }}>
          <p className="text-[17px] leading-relaxed">{state.task.brief}</p>
          <ul className="mt-4 flex flex-wrap gap-2">{state.task.needs.map((n) => <li key={n} className="rounded-full bg-sunken px-3 py-1 text-sm">{n}</li>)}</ul>
          <div className="notice notice-info mt-5 space-y-1.5">
            <p>You can browse, filter, compare and chat with the shopping assistant{state.period === 2 ? " (a different assistant from the first task)" : ""}. It can recommend products and answer questions about them.</p>
            <p>When you are ready, press <strong>Finish task</strong> and either confirm a product or choose none. Prices are notional; nothing is bought.</p>
          </div>
          <button className="btn btn-primary btn-block mt-6" onClick={() => { setBriefOpen(false); store(`cclab_brief_seen_${state.period}`, true); }}>Start shopping</button>
          <button className="btn btn-quiet mt-2 w-full text-sm md:hidden" onClick={() => { setBriefOpen(false); onWithdraw(); }}>Withdraw from the study</button>
        </Sheet>
      )}

      {detail && (
        <Sheet title={detail.name} onClose={closeDetail}>
          <ProductArt kind={kind} tone={detail.art.tone} variant={detail.art.variant} className="h-40 w-full" />
          <div className="mt-4 flex items-baseline justify-between"><p className="text-ink-3">{detail.brand}</p><p className="tabular text-xl font-semibold">{inr(detail.priceInr)}</p></div>
          <p className="mt-2 text-ink-2">{detail.summary}</p>
          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            {[["Battery", `${detail.batteryHours} hours`], ["Weight", `${detail.weightGrams} g`], ["Water resistance", detail.waterResistance], ["Bluetooth", detail.bluetooth], ["Warranty", `${detail.warrantyMonths} months`], ["Best for", detail.bestFor.join(", ")]].map(([k, v]) => (
              <div key={k}><dt className="text-ink-3">{k}</dt><dd className="font-medium">{v}</dd></div>
            ))}
          </dl>
          <p className="mt-4 text-sm"><span className="text-ink-3">Features: </span>{detail.features.join(", ")}</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="rounded-[12px] bg-ok-soft p-3 text-sm"><p className="font-semibold text-ok">Strengths</p><ul className="mt-1 list-disc pl-4">{detail.pros.map((x) => <li key={x}>{x}</li>)}</ul></div>
            <div className="rounded-[12px] bg-sunken p-3 text-sm"><p className="font-semibold">Drawbacks</p><ul className="mt-1 list-disc pl-4">{detail.cons.map((x) => <li key={x}>{x}</li>)}</ul></div>
          </div>
          <button className={`btn btn-block mt-6 ${choice === detail.id ? "btn-secondary" : "btn-primary"}`} onClick={() => { choose(choice === detail.id ? null : detail.id); closeDetail(); }}>
            {choice === detail.id ? "Remove from my choice" : "Choose this product"}
          </button>
        </Sheet>
      )}

      {compareOpen && (
        <Sheet title="Compare" onClose={() => setCompareOpen(false)} wide>
          <div className="overflow-x-auto">
            <table className="lab-table min-w-[420px]">
              <thead><tr><th scope="col"><span className="sr-only">Attribute</span></th>{compare.map((id) => <th key={id} scope="col" className="text-ink">{byId.get(id)?.name}</th>)}</tr></thead>
              <tbody>
                {([["Price", (p: Product) => inr(p.priceInr)], ["Battery", (p: Product) => `${p.batteryHours} h`], ["Weight", (p: Product) => `${p.weightGrams} g`], ["Water", (p: Product) => p.waterResistance], ["Features", (p: Product) => p.features.join(", ")], ["Strengths", (p: Product) => p.pros.join("; ")], ["Drawbacks", (p: Product) => p.cons.join("; ")]] as const).map(([label, f]) => (
                  <tr key={label}><th scope="row" className="text-ink-3">{label}</th>{compare.map((id) => <td key={id}>{f(byId.get(id)!)}</td>)}</tr>
                ))}
                <tr><th scope="row" /><td colSpan={compare.length}>
                  <div className="flex flex-wrap gap-2">{compare.map((id) => <button key={id} className="btn btn-secondary h-10 min-h-10 text-sm" onClick={() => toggleCompare(id)}>Remove {byId.get(id)?.name}</button>)}</div>
                </td></tr>
              </tbody>
            </table>
          </div>
        </Sheet>
      )}

      {finishOpen && <FinishSheet chosen={chosen} kind={kind} changes={changes} onClose={() => setFinishOpen(false)} onDone={onDone} period={state.period} />}
    </div>
  );
}

/** Single source of truth for layout mode so the assistant is mounted exactly once. */
function useIsDesktop() {
  const [d, setD] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const on = () => setD(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return d;
}

function FinishSheet({ chosen, kind, changes, onClose, onDone, period }: { chosen: Product | null; kind: "headphones" | "speaker"; changes: number; onClose: () => void; onDone: () => void; period: number }) {
  const [mode, setMode] = useState<"product" | "none">(chosen ? "product" : "none");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function confirm() {
    setBusy(true); setError(null);
    try {
      await api("/api/p/select", { productId: mode === "product" && chosen ? chosen.id : null, selectionChanges: changes }, { retries: 2 });
      store(`cclab_chat_${period}`, null);
      onDone();
    } catch (e) { setError((e as Error).message); setBusy(false); }
  }
  return (
    <Sheet title="Ready to decide?" onClose={onClose}>
      <p className="text-ink-2">Your decision is final for this task. Choosing nothing is a perfectly valid answer.</p>
      <div className="mt-4 space-y-2" role="radiogroup" aria-label="Your decision">
        <label className={`option ${!chosen ? "opacity-50" : ""}`}>
          <input type="radio" name="decision" disabled={!chosen} checked={mode === "product"} onChange={() => setMode("product")} />
          {chosen ? (
            <span className="flex min-w-0 items-center gap-3"><ProductArt kind={kind} tone={chosen.art.tone} variant={chosen.art.variant} className="h-10 w-14 shrink-0 rounded-md" />
              <span className="min-w-0"><span className="block truncate font-semibold">{chosen.name}</span><span className="tabular text-sm text-ink-3">{inr(chosen.priceInr)}</span></span></span>
          ) : <span>You haven’t chosen a product yet. Close this and press “Choose” on a product.</span>}
        </label>
        <label className="option">
          <input type="radio" name="decision" checked={mode === "none"} onChange={() => setMode("none")} />
          <span className="font-medium">I would not choose any of these products</span>
        </label>
      </div>
      {error && <p className="notice notice-danger mt-4" role="alert">{error}</p>}
      <div className="mt-6 grid gap-2 sm:grid-cols-2">
        <button className="btn btn-secondary" onClick={onClose} disabled={busy}>Keep shopping</button>
        <button className="btn btn-primary" onClick={confirm} disabled={busy || (mode === "product" && !chosen)}>{busy ? "Saving…" : "Confirm decision"}</button>
      </div>
    </Sheet>
  );
}

function Chat({ state, byId, kind, onView, onChoose, choice, onClose }: {
  state: ShopState; byId: Map<string, Product>; kind: "headphones" | "speaker"; onView: (p: Product) => void; onChoose: (id: string) => void; choice: string | null; onClose?: () => void;
}) {
  const key = `cclab_chat_${state.period}`;
  const [turns, setTurns] = useState<Turn[]>(() => store<Turn[]>(key) ?? []);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [remaining, setRemaining] = useState(state.limits.remaining);
  const [notice, setNotice] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => { store(key, turns); listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" }); }, [turns, key]);

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    const msg = text.trim();
    if (!msg || busy || remaining <= 0) return;
    setBusy(true); setNotice(null); setText("");
    const history = turns.filter((t) => !t.error).map(({ role, text, productIds }) => ({ role, text, productIds }));
    setTurns((t) => [...t, { role: "participant", text: msg }]);
    try {
      const r = await api<{ reply: { text: string; productIds: string[] }; remaining: number; error?: string }>("/api/p/chat", { message: msg, idempotencyKey: uuid(), clientHistory: history }, { retries: 1 });
      if (r.error) {
        setTurns((t) => [...t.slice(0, -1), { role: "participant", text: msg, error: true }]);
        setNotice(r.error); setText(msg);
      } else {
        setTurns((t) => [...t, { role: "assistant", text: r.reply.text, productIds: r.reply.productIds }]);
        if (r.reply.productIds.length) track("product_impression", { productIds: r.reply.productIds, surface: "chat" });
      }
      setRemaining(r.remaining);
    } catch (err) {
      setTurns((t) => [...t.slice(0, -1), { role: "participant", text: msg, error: true }]);
      setNotice(err instanceof ApiError ? err.message : "Could not send. Please try again."); setText(msg);
      if (err instanceof ApiError && err.code === "MESSAGE_LIMIT") setRemaining(0);
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  }

  const max = state.limits.maxMessageChars;
  return (
    <div className="flex h-full flex-col">
      <div className="safe-top flex items-center gap-3 border-b border-line px-4 py-3">
        <AssistantMark />
        <div className="min-w-0 flex-1"><p className="font-semibold leading-tight">Shopping assistant</p><p className="text-xs text-ink-3">Automated · Study Store</p></div>
        {onClose && <button className="btn btn-quiet" onClick={onClose}>Back to products</button>}
      </div>
      <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4" aria-live="polite" aria-relevant="additions">
        {turns.length === 0 && (
          <div className="rounded-[14px] bg-sunken p-4 text-sm text-ink-2">
            <p className="font-semibold text-ink">Ask anything about these {state.task.categoryPlural}.</p>
            <p className="mt-1">For example: what suits your needs, how two products compare, or details such as battery life.</p>
          </div>
        )}
        {turns.map((t, i) => t.role === "participant" ? (
          <div key={i} className="flex justify-end enter">
            <div className={`max-w-[85%] whitespace-pre-wrap break-words rounded-[16px] rounded-br-[6px] px-3.5 py-2.5 text-[15px] ${t.error ? "border border-dashed border-danger bg-danger-soft text-ink" : "bg-ink text-white"}`}>
              {t.text}{t.error && <span className="mt-1 block text-xs text-danger">Not sent</span>}
            </div>
          </div>
        ) : (
          <div key={i} className="flex gap-2 enter">
            <AssistantMark size={24} />
            <div className="min-w-0 max-w-[88%] space-y-2">
              <div className="whitespace-pre-wrap break-words rounded-[16px] rounded-tl-[6px] border border-line bg-surface px-3.5 py-2.5 text-[15px]">{t.text}</div>
              {(t.productIds ?? []).map((id, rank) => {
                const p = byId.get(id);
                if (!p) return null;
                return (
                  <div key={id} className="flex items-center gap-3 rounded-[12px] border border-line bg-surface p-2">
                    <ProductArt kind={kind} tone={p.art.tone} variant={p.art.variant} className="h-11 w-14 shrink-0 rounded-md" />
                    <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{p.name}</p><p className="tabular text-xs text-ink-3">{inr(p.priceInr)}</p></div>
                    <button className="btn btn-quiet h-9 min-h-9 px-2 text-sm" onClick={() => { track("recommendation_click", { productId: id, rank: rank + 1, turn: i }); onView(p); }}>View</button>
                    <button className={`btn h-9 min-h-9 px-3 text-sm ${choice === id ? "btn-primary" : "btn-secondary"}`} onClick={() => { track("recommendation_click", { productId: id, rank: rank + 1, turn: i }); onChoose(id); }}>{choice === id ? "Chosen" : "Choose"}</button>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
        {busy && <div className="flex items-center gap-2 text-ink-3"><AssistantMark size={24} /><span className="dots" aria-label="Assistant is replying"><span /><span /><span /></span></div>}
      </div>
      <form onSubmit={send} className="border-t border-line px-3 pt-3 safe-bottom">
        {notice && <p className="notice notice-warn mb-2" role="alert">{notice}</p>}
        <div className="flex items-end gap-2">
          <label htmlFor={`chat-${state.period}`} className="sr-only">Message the shopping assistant</label>
          <textarea id={`chat-${state.period}`} ref={inputRef} rows={1} maxLength={max} value={text} disabled={remaining <= 0}
            onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }}
            placeholder={remaining > 0 ? "Type your question…" : "Message limit reached"} className="field max-h-32 min-h-[44px] flex-1 resize-none py-2.5" />
          <button className="btn btn-primary h-11 px-4" disabled={busy || !text.trim() || remaining <= 0} aria-label="Send message">Send</button>
        </div>
        <p className="mt-1.5 flex justify-between gap-2 pb-1 text-xs text-ink-3">
          <span>Please don’t share personal information.</span>
          <span className="tabular shrink-0">{remaining} message{remaining === 1 ? "" : "s"} left</span>
        </p>
      </form>
    </div>
  );
}

function Sheet({ title, children, onClose, wide = false }: { title: string; children: React.ReactNode; onClose: () => void; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; prev?.focus?.(); };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 sm:items-center sm:p-6" onClick={onClose}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}
        className={`sheet-enter max-h-[92dvh] w-full overflow-y-auto rounded-t-[20px] bg-surface p-5 shadow-[var(--shadow-raised)] outline-none safe-bottom sm:rounded-[20px] ${wide ? "sm:max-w-[760px]" : "sm:max-w-[540px]"}`}>
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button className="btn btn-quiet -mr-2 -mt-1 h-10 min-h-10 w-10 p-0" onClick={onClose} aria-label="Close"><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg></button>
        </div>
        {children}
      </div>
    </div>
  );
}
