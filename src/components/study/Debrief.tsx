"use client";
import { useEffect } from "react";
import Link from "next/link";
import { DEBRIEF } from "@/lib/consent";
import { STUDY_INFO } from "@/lib/study-info";
import { store } from "./client";

export function Debrief({ completionCode, withdrawalCode }: { completionCode: string | null; withdrawalCode: string | null }) {
  useEffect(() => { store("cclab_completed_before", true); }, []);
  return (
    <section className="mx-auto max-w-[620px] px-5 py-10 enter">
      <p className="text-sm font-semibold text-accent">Complete</p>
      <h1 className="mt-1 text-2xl font-semibold">Thank you for taking part</h1>
      <div className="mt-4 space-y-3 text-[16px] text-ink-2">{DEBRIEF.map((p) => <p key={p.slice(0, 20)}>{p}</p>)}</div>

      {completionCode && (
        <div className="card mt-6 p-4">
          <p className="text-sm text-ink-3">Recruitment platform completion code</p>
          <p className="mt-1 font-mono text-xl font-semibold tracking-wider">{completionCode}</p>
        </div>
      )}
      {withdrawalCode && (
        <div className="card mt-3 p-4">
          <p className="text-sm text-ink-3">Your private withdrawal code</p>
          <p className="mt-1 font-mono text-xl font-semibold tracking-wider">{withdrawalCode}</p>
          <p className="mt-2 text-sm text-ink-2">Keep this if you might want your answers deleted later. Use it on the <Link className="underline underline-offset-4" href="/withdraw">withdrawal page</Link>.</p>
        </div>
      )}
      <p className="mt-6 text-sm text-ink-3">Questions or concerns: <a className="underline underline-offset-4" href={`mailto:${STUDY_INFO.contactEmail}`}>{STUDY_INFO.contactEmail}</a>. You can close this page now.</p>
    </section>
  );
}

export function EndScreen({ title, body }: { title: string; body: string }) {
  return (
    <section className="mx-auto max-w-[620px] px-5 py-12 enter">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="mt-3 text-ink-2">{body}</p>
    </section>
  );
}
