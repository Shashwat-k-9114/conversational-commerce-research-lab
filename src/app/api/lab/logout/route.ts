import type { NextRequest } from "next/server";
import { logout } from "@/lib/server/auth";
import { problem, sameOrigin } from "@/lib/server/security";

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return problem(403, "BAD_ORIGIN", "Request origin not allowed");
  return logout();
}
