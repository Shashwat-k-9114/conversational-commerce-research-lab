import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { json } from "@/lib/server/security";
import { getExperiment } from "@/lib/server/ops";

export const dynamic = "force-dynamic";
/** Public liveness check. Reveals no counts, outcomes or secrets. */
export async function GET() {
  try {
    await db().execute(sql`select 1`);
    const exp = await getExperiment();
    const open = exp.lifecycleState === "LIVE_COLLECTION" || exp.lifecycleState === "PILOT";
    return json({ ok: true, database: "up", recruitmentOpen: open && !exp.enrolmentPaused });
  } catch {
    return json({ ok: false, database: "unreachable" }, 503);
  }
}
