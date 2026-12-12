import { labRoute } from "@/lib/server/route";
import { buildExport } from "@/lib/server/exports";
import { problem, sameOrigin } from "@/lib/server/security";

export const maxDuration = 60;
export const POST = labRoute(async (req, r) => {
  if (!sameOrigin(req)) return problem(403, "BAD_ORIGIN", "Request origin not allowed");
  const kind = req.nextUrl.searchParams.get("kind") === "FULL" ? "FULL" : "OPERATIONAL";
  const cohort = req.nextUrl.searchParams.get("cohort") === "PILOT" ? "PILOT" : "MAIN";
  const { zip, name, files } = await buildExport(r, kind, cohort);
  if (req.nextUrl.searchParams.get("format") === "csv") {
    // One row per participant: the file most people open in Excel / Google Sheets.
    const csv = files["analysis_ready_wide.csv"] ?? "";
    return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name.replace(/\.zip$/, "")}-one-row-per-participant.csv"`, "Cache-Control": "no-store" } });
  }
  return new Response(Buffer.from(zip), { headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "no-store" } });
});
