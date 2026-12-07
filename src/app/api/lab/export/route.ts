import { labRoute } from "@/lib/server/route";
import { buildExport } from "@/lib/server/exports";
import { problem, sameOrigin } from "@/lib/server/security";

export const maxDuration = 60;
export const POST = labRoute(async (req, r) => {
  if (!sameOrigin(req)) return problem(403, "BAD_ORIGIN", "Request origin not allowed");
  const kind = req.nextUrl.searchParams.get("kind") === "FULL" ? "FULL" : "OPERATIONAL";
  const cohort = req.nextUrl.searchParams.get("cohort") === "PILOT" ? "PILOT" : "MAIN";
  const { zip, name } = await buildExport(r, kind, cohort);
  return new Response(Buffer.from(zip), { headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "no-store" } });
});
