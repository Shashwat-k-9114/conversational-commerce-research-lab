import type { Metadata } from "next";
import Link from "next/link";
import { Wordmark } from "@/components/Brand";
import { VisitBeacon } from "@/components/VisitBeacon";
import { WithdrawByCode } from "./WithdrawByCode";
import { STUDY_INFO } from "@/lib/study-info";

export const metadata: Metadata = { title: "Withdraw" };

export default function WithdrawPage() {
  return (
    <div className="mx-auto min-h-dvh max-w-[620px] px-5">
      <VisitBeacon page="withdraw" />
      <header className="safe-top py-5"><Link href="/" aria-label="Study home"><Wordmark /></Link></header>
      <main id="main" className="py-6">
        <h1 className="text-2xl font-semibold">Withdraw your data</h1>
        <p className="mt-2 text-ink-2">Enter the private code you were given after giving consent. Your answers will be deleted. This works until the dataset is frozen for analysis.</p>
        <WithdrawByCode />
        <p className="mt-8 text-sm text-ink-3">Lost your code? Email <a className="underline underline-offset-4" href={`mailto:${STUDY_INFO.contactEmail}`}>{STUDY_INFO.contactEmail}</a> with the approximate date and time you took part. Because we hold no identifying information, we may not be able to find your record without the code.</p>
      </main>
    </div>
  );
}
