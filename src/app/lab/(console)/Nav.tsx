"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

const ITEMS = [
  ["/lab", "Overview"], ["/lab/recruitment", "Recruitment"], ["/lab/allocation", "Allocation"], ["/lab/participants", "Participants"],
  ["/lab/behaviour", "Behaviour"], ["/lab/ai", "AI operations"], ["/lab/quality", "Data quality"], ["/lab/protocol", "Protocol & lifecycle"],
  ["/lab/exports", "Exports"], ["/lab/analysis", "Analysis"], ["/lab/account", "Account"],
] as const;

export function Nav({ name, state }: { name: string; state: string }) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const links = (
    <ul className="space-y-0.5">
      {ITEMS.map(([href, label]) => {
        const active = href === "/lab" ? path === "/lab" : path.startsWith(href);
        return <li key={href}><Link href={href} onClick={() => setOpen(false)} aria-current={active ? "page" : undefined}
          className={`flex h-9 items-center rounded-[8px] px-3 text-[14px] ${active ? "bg-ink text-white" : "text-ink-2 hover:bg-sunken"}`}>{label}</Link></li>;
      })}
    </ul>
  );
  return (
    <>
      <div className="flex items-center justify-between border-b border-line px-4 py-3 lg:hidden">
        <span className="text-sm font-semibold">Research Lab · <span className="text-ink-3">{state}</span></span>
        <button className="btn btn-quiet" aria-expanded={open} aria-controls="lab-nav" onClick={() => setOpen((o) => !o)}>Menu</button>
      </div>
      <nav id="lab-nav" aria-label="Research dashboard" className={`${open ? "block" : "hidden"} border-b border-line p-3 lg:block lg:border-b-0 lg:p-4`}>
        <div className="mb-4 hidden px-3 lg:block">
          <p className="text-[13px] font-semibold">Conversational Commerce</p>
          <p className="text-[13px] text-ink-3">Research Lab</p>
          <p className="mt-3 inline-flex rounded-md bg-sunken px-2 py-0.5 text-[11px] font-semibold tracking-wide text-ink-2">{state}</p>
        </div>
        {links}
        <div className="mt-6 border-t border-line px-3 pt-4 text-[13px] text-ink-3">
          <p className="truncate">{name}</p>
          <button className="mt-1 underline underline-offset-4 hover:text-ink" onClick={async () => { await fetch("/api/lab/logout", { method: "POST" }); router.replace("/lab/login"); router.refresh(); }}>Sign out</button>
        </div>
      </nav>
    </>
  );
}
