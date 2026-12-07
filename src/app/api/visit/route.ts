import type { NextRequest } from "next/server";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { json, readJson, requesterKey } from "@/lib/server/security";
import { db, schema } from "@/lib/db";
import { rateLimit } from "@/lib/server/ops";
import { sanitiseSource } from "@/lib/server/device";

/** Aggregate page-visit counter: increments a per-day x source counter; no per-visitor record. */
export async function POST(req: NextRequest) {
  try {
    const parsed = await readJson(req, z.object({ page: z.enum(["landing", "withdraw"]), source: z.string().max(64).optional() }).strict(), 256);
    if (!parsed.ok) return parsed.res;
    if (!(await rateLimit(`visit:${requesterKey(req)}`, 30, 3600))) return json({ ok: true });
    const sources = (await db().select({ code: schema.recruitmentSources.code }).from(schema.recruitmentSources)).map((s) => s.code);
    const source = sanitiseSource(parsed.data.source, sources);
    await db().execute(sql`insert into visit_counters (day, source, page, count) values ((now() at time zone 'utc')::date, ${source}, ${parsed.data.page}, 1)
      on conflict (day, source, page) do update set count = visit_counters.count + 1`);
    return json({ ok: true });
  } catch { return json({ ok: true }); }
}
