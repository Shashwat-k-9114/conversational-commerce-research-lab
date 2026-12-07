import { json } from "@/lib/server/security";
import { participantRoute } from "@/lib/server/route";
import { publicState } from "@/lib/server/participant";

export const dynamic = "force-dynamic";
export const GET = participantRoute(async (_req, p) => json(await publicState(p)));
