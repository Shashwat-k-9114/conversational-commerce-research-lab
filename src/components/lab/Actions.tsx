"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

async function post(path: string, body: unknown) {
  const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), credentials: "same-origin" });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d?.error?.message ?? `Request failed (${r.status})`);
  return d;
}

/** A button that POSTs a fixed body after an optional confirmation, then refreshes server data. */
export function ActionButton({ path, body, label, confirm, tone = "secondary", onResult }: { path: string; body: unknown; label: string; confirm?: string; tone?: "primary" | "secondary" | "danger"; onResult?: (d: unknown) => void }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <span className="inline-flex flex-col gap-1">
      <button className={`btn btn-${tone}`} disabled={busy} onClick={async () => {
        if (confirm && !window.confirm(confirm)) return;
        setBusy(true); setMsg(null);
        try { const d = await post(path, body); onResult?.(d); setMsg({ ok: true, text: "Done" }); router.refresh(); }
        catch (e) { setMsg({ ok: false, text: (e as Error).message }); } finally { setBusy(false); }
      }}>{busy ? "Working…" : label}</button>
      {msg && <span role="status" className={`text-xs ${msg.ok ? "text-ok" : "text-danger"}`}>{msg.text}</span>}
    </span>
  );
}

/** Generic small form: fields -> JSON body. */
export function ActionForm({ path, fields, submit, extra = {}, confirm }: {
  path: string; submit: string; extra?: Record<string, unknown>; confirm?: string;
  fields: { name: string; label: string; type?: "text" | "number" | "select" | "textarea" | "url" | "password"; options?: string[]; placeholder?: string; defaultValue?: string | number }[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <form className="space-y-3" onSubmit={async (e) => {
      e.preventDefault();
      if (confirm && !window.confirm(confirm)) return;
      const fd = new FormData(e.currentTarget);
      const body: Record<string, unknown> = { ...extra };
      for (const f of fields) body[f.name] = f.type === "number" ? Number(fd.get(f.name)) : String(fd.get(f.name) ?? "");
      setBusy(true); setMsg(null);
      try { await post(path, body); setMsg({ ok: true, text: "Saved" }); router.refresh(); }
      catch (err) { setMsg({ ok: false, text: (err as Error).message }); } finally { setBusy(false); }
    }}>
      {fields.map((f) => (
        <div key={f.name}>
          <label className="label text-sm" htmlFor={`${path}-${f.name}`}>{f.label}</label>
          {f.type === "select" ? (
            <select id={`${path}-${f.name}`} name={f.name} className="field" defaultValue={f.defaultValue}>{f.options!.map((o) => <option key={o}>{o}</option>)}</select>
          ) : f.type === "textarea" ? (
            <textarea id={`${path}-${f.name}`} name={f.name} className="field min-h-20" placeholder={f.placeholder} defaultValue={f.defaultValue} />
          ) : (
            <input id={`${path}-${f.name}`} name={f.name} type={f.type === "number" ? "number" : f.type === "url" ? "url" : f.type === "password" ? "password" : "text"} autoComplete={f.type === "password" ? "off" : undefined} className="field" placeholder={f.placeholder} defaultValue={f.defaultValue} />
          )}
        </div>
      ))}
      <button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : submit}</button>
      {msg && <p role="status" className={`text-sm ${msg.ok ? "text-ok" : "text-danger"}`}>{msg.text}</p>}
    </form>
  );
}

export function PreviewLink() {
  const [link, setLink] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div>
      <button className="btn btn-secondary" onClick={async () => {
        setErr(null);
        try { const d = await post("/api/lab/preview", { hours: 24 }); setLink(`${window.location.origin}${d.path}`); }
        catch (e) { setErr((e as Error).message); }
      }}>Create 24-hour preview link</button>
      {link && <div className="mt-2 break-all rounded-[10px] bg-sunken p-3 font-mono text-xs">{link}</div>}
      {err && <p className="mt-2 text-sm text-danger">{err}</p>}
    </div>
  );
}

export function ExportButton({ kind, cohort, disabled, reason }: { kind: "OPERATIONAL" | "FULL"; cohort: "MAIN" | "PILOT"; disabled?: boolean; reason?: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col gap-1">
      <button className="btn btn-secondary" disabled={disabled || busy} title={reason} onClick={async () => {
        setBusy(true); setErr(null);
        try {
          const r = await fetch(`/api/lab/export?kind=${kind}&cohort=${cohort}`, { method: "POST", credentials: "same-origin" });
          if (!r.ok) { const d = await r.json().catch(() => ({})); throw new Error(d?.error?.message ?? "Export failed"); }
          const blob = await r.blob();
          const name = /filename="([^"]+)"/.exec(r.headers.get("content-disposition") ?? "")?.[1] ?? "export.zip";
          const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click(); URL.revokeObjectURL(a.href);
        } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
      }}>{busy ? "Preparing…" : `${cohort === "MAIN" ? "Main study" : "Pilot"} · ${kind === "FULL" ? "full research package" : "operational package"}`}</button>
      {err && <span className="text-xs text-danger">{err}</span>}
      {disabled && reason && <span className="text-xs text-ink-3">{reason}</span>}
    </span>
  );
}

/** Simplified downloads: a one-row-per-participant CSV and the full ZIP (real participants only). */
export function DownloadButtons({ only }: { only?: "csv" | "zip" }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const go = async (fmt: "csv" | "zip") => {
    setBusy(fmt); setErr(null);
    try {
      const r = await fetch(`/api/lab/export?kind=FULL&cohort=MAIN${fmt === "csv" ? "&format=csv" : ""}`, { method: "POST", credentials: "same-origin" });
      if (!r.ok) { const d = await r.json().catch(() => ({})); throw new Error(d?.error?.message ?? "Download failed"); }
      const blob = await r.blob();
      const name = /filename="([^"]+)"/.exec(r.headers.get("content-disposition") ?? "")?.[1] ?? `responses.${fmt}`;
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click(); URL.revokeObjectURL(a.href);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(null); }
  };
  return (
    <span className="inline-flex flex-col gap-1">
      <span className="flex flex-wrap gap-2">
        {only !== "zip" && <button className="btn btn-primary" disabled={!!busy} onClick={() => go("csv")}>{busy === "csv" ? "Preparing…" : "Download spreadsheet (CSV)"}</button>}
        {only !== "csv" && <button className="btn btn-secondary" disabled={!!busy} onClick={() => go("zip")}>{busy === "zip" ? "Preparing…" : "Download everything (ZIP)"}</button>}
      </span>
      {err && <span className="text-xs text-danger">{err}</span>}
    </span>
  );
}
