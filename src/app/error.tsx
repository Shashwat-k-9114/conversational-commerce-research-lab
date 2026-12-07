"use client";
import { useEffect } from "react";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error("[cclab] client error", error.digest ?? error.message); }, [error]);
  return (
    <main id="main" className="mx-auto max-w-[560px] px-5 py-16">
      <h1 className="text-2xl font-semibold">Something went wrong</h1>
      <p className="mt-3 text-ink-2">Your answers so far are saved. Please try again; if this keeps happening, you can close the page and return later from the same browser.</p>
      <button className="btn btn-primary mt-6" onClick={reset}>Try again</button>
    </main>
  );
}
