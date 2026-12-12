import { json } from "@/lib/server/security";
import { currentParticipant, mapError } from "@/lib/server/route";
import { publicState } from "@/lib/server/participant";

export const dynamic = "force-dynamic";
/** A visitor with no study session yet is simply a new participant: answer 200 rather than 401. */
export async function GET() {
  try {
    const p = await currentParticipant();
    if (!p) return json({ stage: "NEW" });
    return json(await publicState(p));
  } catch (e) {
    return mapError(e, null);
  }
}
