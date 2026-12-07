import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { readJson, problem, requesterKey } from "@/lib/server/security";
import { describeDevice, sanitiseCampaign, sanitiseSource, utcOffsetBucket } from "@/lib/server/device";
import { startParticipant } from "@/lib/server/participant";
import { mapError, setParticipantCookie } from "@/lib/server/route";
import { rateLimit } from "@/lib/server/ops";
import { verifyPreview } from "@/lib/server/lab";
import { db, schema } from "@/lib/db";

const body = z.object({
  eligibility: z.object({ isAdult: z.boolean(), understandsEnglish: z.boolean(), shoppedOnlineLast12m: z.boolean(), previouslyParticipated: z.boolean() }).strict(),
  client: z.object({ viewportWidth: z.number().int().min(100).max(10000).optional(), utcOffsetMinutes: z.number().int().min(-900).max(900).optional(), language: z.string().max(35).optional() }).strict(),
  source: z.string().max(64).optional(),
  campaign: z.string().max(64).optional(),
  preview: z.string().max(200).optional(),
  synthetic: z.literal(true).optional(),
}).strict();

export async function POST(req: NextRequest) {
  try {
    const parsed = await readJson(req, body, 4096);
    if (!parsed.ok) return parsed.res;
    const d = parsed.data;
    const simulation = d.synthetic === true && process.env.CCLAB_ALLOW_SYNTHETIC === "1" && process.env.VERCEL_ENV !== "production";
    // Generous per-network limit: many participants share carrier-grade NAT addresses.
    if (!simulation && !(await rateLimit(`start:${requesterKey(req)}`, 60, 3600))) return problem(429, "RATE_LIMITED", "Too many attempts from this network. Please try again later.");
    const sources = (await db().select({ code: schema.recruitmentSources.code }).from(schema.recruitmentSources)).map((s) => s.code);
    const dev = describeDevice(req.headers.get("user-agent") ?? "", d.client.viewportWidth);
    const lang = (d.client.language ?? "").replace(/[^A-Za-z-]/g, "").slice(0, 12) || null;
    const isPreview = verifyPreview(d.preview);
    // Synthetic cohort: only in an isolated test deployment that explicitly enables it, never on Vercel production.
    const synthetic = simulation;
    const { token, participant } = await startParticipant({
      eligibility: d.eligibility,
      device: { ...dev, browserLanguage: lang, utcOffsetBucket: utcOffsetBucket(d.client.utcOffsetMinutes) },
      source: sanitiseSource(d.source, sources), campaign: sanitiseCampaign(d.campaign),
      cohortOverride: synthetic ? "SYNTHETIC" : isPreview ? "INTERNAL_TEST" : undefined,
    });
    const res = NextResponse.json({ stage: participant.stage }, { headers: { "Cache-Control": "no-store" } });
    setParticipantCookie(res, token);
    return res;
  } catch (e) {
    return mapError(e, null);
  }
}
