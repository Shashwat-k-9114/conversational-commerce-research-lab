"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function LoginForm() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <form className="space-y-4" onSubmit={async (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      setBusy(true); setErr(null);
      const r = await fetch("/api/lab/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: fd.get("email"), password: fd.get("password") }) }).catch(() => null);
      if (r?.ok) { router.replace("/lab"); router.refresh(); return; }
      const d = await r?.json().catch(() => ({}));
      setErr(d?.error?.message ?? "Could not sign in."); setBusy(false);
    }}>
      <div><label className="label" htmlFor="email">Email</label><input id="email" name="email" type="email" autoComplete="username" required className="field" /></div>
      <div><label className="label" htmlFor="password">Password</label><input id="password" name="password" type="password" autoComplete="current-password" required className="field" /></div>
      {err && <p className="notice notice-danger" role="alert">{err}</p>}
      <button className="btn btn-primary btn-block" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
    </form>
  );
}

export function SetupForm({ token }: { token: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <form className="space-y-4" onSubmit={async (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      if (fd.get("password") !== fd.get("confirm")) { setErr("The passwords do not match."); return; }
      setBusy(true); setErr(null);
      const r = await fetch("/api/lab/setup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, password: fd.get("password") }) }).catch(() => null);
      if (r?.ok) { router.replace("/lab"); router.refresh(); return; }
      const d = await r?.json().catch(() => ({}));
      setErr(d?.error?.message ?? "Could not set the password."); setBusy(false);
    }}>
      <div><label className="label" htmlFor="password">New password</label><input id="password" name="password" type="password" autoComplete="new-password" minLength={12} required className="field" />
        <p className="hint mt-1">At least 12 characters, mixing three of: lowercase, uppercase, digits, symbols. A long passphrase (20+ characters) also works.</p></div>
      <div><label className="label" htmlFor="confirm">Confirm password</label><input id="confirm" name="confirm" type="password" autoComplete="new-password" required className="field" /></div>
      {err && <p className="notice notice-danger" role="alert">{err}</p>}
      <button className="btn btn-primary btn-block" disabled={busy}>{busy ? "Saving…" : "Set password and sign in"}</button>
    </form>
  );
}
