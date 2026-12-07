"use client";
import { useEffect } from "react";

/** Increments an aggregate daily visit counter once per browser tab session. No identifiers are sent. */
export function VisitBeacon({ page, source }: { page: "landing" | "withdraw"; source?: string }) {
  useEffect(() => {
    const key = `cclab_visit_${page}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch { /* storage unavailable: still count once per load */ }
    fetch("/api/visit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ page, source }), keepalive: true }).catch(() => {});
  }, [page, source]);
  return null;
}
