"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "./client";

export function WithdrawDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (open) ref.current?.focus(); }, [open]);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) onClose(); };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [open, busy, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-ink/40 sm:items-center sm:p-6">
      <div ref={ref} tabIndex={-1} role="alertdialog" aria-modal="true" aria-labelledby="wd-title" className="sheet-enter w-full rounded-t-[20px] bg-surface p-5 outline-none safe-bottom sm:max-w-[480px] sm:rounded-[20px]">
        {done ? (
          <>
            <h2 id="wd-title" className="text-lg font-semibold">You have withdrawn</h2>
            <p className="mt-2 text-ink-2">Your answers have been deleted. Thank you for your time. You can close this page.</p>
          </>
        ) : (
          <>
            <h2 id="wd-title" className="text-lg font-semibold">Withdraw from the study?</h2>
            <p className="mt-2 text-ink-2">Everything you have provided so far will be deleted straight away. You do not need to give a reason.</p>
            {error && <p className="notice notice-danger mt-3" role="alert">{error}</p>}
            <div className="mt-5 grid gap-2 sm:grid-cols-2">
              <button className="btn btn-secondary" onClick={onClose} disabled={busy}>Keep going</button>
              <button className="btn btn-danger" disabled={busy} onClick={async () => {
                setBusy(true); setError(null);
                try { await api("/api/p/withdraw", { confirm: true }); try { sessionStorage.clear(); } catch { /* ignore */ } setDone(true); }
                catch (e) { setError((e as Error).message); } finally { setBusy(false); }
              }}>{busy ? "Deleting…" : "Withdraw and delete"}</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
