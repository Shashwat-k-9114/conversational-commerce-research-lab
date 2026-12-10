import Link from "next/link";
import { Wordmark } from "@/components/Brand";
import { VisitBeacon } from "@/components/VisitBeacon";
import { STUDY_INFO } from "@/lib/study-info";
import { getExperiment } from "@/lib/server/ops";
import { publicEnrolmentCohort } from "@/lib/lifecycle";
import { verifyPreview } from "@/lib/server/lab";

export const dynamic = "force-dynamic";

async function studyStatus() {
  try {
    const exp = await getExperiment();
    return { open: publicEnrolmentCohort(exp.lifecycleState, exp.enrolmentPaused) !== null, ethicsStatus: exp.ethicsStatus, ethicsReference: exp.ethicsReference };
  } catch {
    return { open: false, ethicsStatus: "UNKNOWN", ethicsReference: null };
  }
}

export default async function Landing({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const status = await studyStatus();
  const preview = verifyPreview(sp.preview) ? sp.preview : undefined;
  const canStart = status.open || Boolean(preview);
  const qs = new URLSearchParams(Object.entries({ src: sp.src, c: sp.c, preview }).filter(([, v]) => v) as [string, string][]).toString();
  const ethicsApproved = status.ethicsStatus === "APPROVED" || status.ethicsStatus === "EXEMPT_DETERMINED";
  const selfAssessed = status.ethicsStatus === "SELF_ASSESSED_NO_COMMITTEE";

  return (
    <div className="mx-auto flex min-h-dvh max-w-[1080px] flex-col px-5 sm:px-8">
      <VisitBeacon page="landing" source={sp.src} />
      <header className="safe-top flex items-center justify-between py-5">
        <Wordmark />
        <Link href="/withdraw" className="text-sm text-ink-3 underline-offset-4 hover:text-ink hover:underline">Withdraw</Link>
      </header>

      <main id="main" className="grid flex-1 gap-10 pb-16 pt-6 md:grid-cols-[1.15fr_1fr] md:gap-14 md:pt-14">
        <section className="enter">
          <p className="mb-3 text-sm font-semibold text-accent">Online research study · about {STUDY_INFO.durationMinutes} minutes</p>
          <h1 className="text-[30px] font-semibold leading-[1.12] sm:text-[38px]">How do people choose products with a shopping assistant?</h1>
          <p className="mt-4 max-w-[52ch] text-[17px] text-ink-2">
            You will complete two short shopping tasks in a fictional online store. In each task you can browse products and chat with a different automated shopping assistant, then choose a product — or choose none. After each task we ask a few questions about your experience.
          </p>

          <div className="mt-8 max-md:hidden">
            <StartBlock canStart={canStart} qs={qs} preview={Boolean(preview)} />
          </div>
        </section>

        <section aria-label="Study details" className="enter space-y-3 [animation-delay:60ms]">
          <Detail title="What you will do" body="Two shopping tasks (headphones and portable speakers), each followed by a short questionnaire, then three final questions." />
          <Detail title="Nothing to buy, nothing paid" body="Products, brands and prices are fictional. No payment, account or purchase is involved, and taking part is unpaid." />
          <Detail title="Who can take part" body="Adults aged 18 or over who read English and have shopped online in the past 12 months. Please take part only once." />
          <Detail title="Your privacy" body="We do not ask for your name, contact details or exact location. Please do not type personal information into the chat. You can withdraw at any time, and afterwards with a private code." />
          <Detail title="Voluntary" body="You can stop at any point without giving a reason. Choosing not to take part has no consequences." />
          <div className="card p-4 text-sm text-ink-2">
            <p className="font-semibold text-ink">Researchers</p>
            <p className="mt-1">{STUDY_INFO.researchers.map((r) => r.name).join(" and ")} · {STUDY_INFO.institution}</p>
            <p className="mt-1">Questions: <a className="underline underline-offset-4" href={`mailto:${STUDY_INFO.contactEmail}`}>{STUDY_INFO.contactEmail}</a></p>
            <p className="mt-2 text-ink-3">{ethicsApproved ? `Ethics review: ${status.ethicsReference}` : selfAssessed ? STUDY_INFO.selfAssessedLine : STUDY_INFO.ethicsLine}</p>
          </div>
        </section>
      </main>

      <div className="sticky bottom-0 -mx-5 border-t border-line border-t border-line bg-paper px-5 py-3 safe-bottom md:hidden">
        <StartBlock canStart={canStart} qs={qs} preview={Boolean(preview)} compact />
      </div>
    </div>
  );
}

function Detail({ title, body }: { title: string; body: string }) {
  return (
    <div className="card p-4">
      <h2 className="text-[15px] font-semibold">{title}</h2>
      <p className="mt-1 text-[15px] text-ink-2">{body}</p>
    </div>
  );
}

function StartBlock({ canStart, qs, preview, compact = false }: { canStart: boolean; qs: string; preview: boolean; compact?: boolean }) {
  if (!canStart) {
    return (
      <div className={compact ? "" : "max-w-md"}>
        <button className="btn btn-primary btn-block" disabled aria-describedby="closed-note">Start the study</button>
        <p id="closed-note" className="mt-2 text-sm text-ink-3">The study is not open to participants yet. Please check back later.</p>
      </div>
    );
  }
  return (
    <div className={compact ? "" : "max-w-md"}>
      {preview && <p className="notice notice-warn mb-3">Researcher preview — responses are stored as internal test data and never analysed.</p>}
      <Link href={`/study${qs ? `?${qs}` : ""}`} className="btn btn-primary btn-block">Start the study</Link>
      {!compact && <p className="mt-2 text-sm text-ink-3">Works best on a phone or computer with a stable connection.</p>}
    </div>
  );
}
