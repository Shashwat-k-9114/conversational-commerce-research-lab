"use client";
import { useState } from "react";

export function WithdrawByCode() {
  const [code, setCode] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [msg, setMsg] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState("busy");
    try {
      const r = await fetch("/api/withdraw", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
      if (!r.ok) { const d = await r.json().catch(() => ({})); setMsg(d?.error?.message ?? "Please check the code and try again."); setState("error"); return; }
      setState("done");
    } catch { setMsg("Could not reach the server. Please try again."); setState("error"); }
  }
  if (state === "done") return <p className="notice notice-ok mt-6" role="status">If that code matched a record, the record has now been deleted. Thank you.</p>;
  return (
    <form onSubmit={submit} className="mt-6">
      <label htmlFor="code" className="label">Withdrawal code</label>
      <input id="code" className="field font-mono uppercase tracking-wider" autoComplete="off" inputMode="text" placeholder="XXXX-XXXX-XXXX" value={code} onChange={(e) => setCode(e.target.value)} maxLength={20} required />
      {state === "error" && <p className="notice notice-danger mt-3" role="alert">{msg}</p>}
      <button className="btn btn-primary mt-4 w-full" disabled={state === "busy" || code.replace(/[^A-Za-z0-9]/g, "").length !== 12}>{state === "busy" ? "Processing…" : "Withdraw and delete my answers"}</button>
    </form>
  );
}
