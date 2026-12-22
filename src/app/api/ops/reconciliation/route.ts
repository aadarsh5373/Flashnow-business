import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { buildReconciliationSummary } from "@/lib/ledger";
import { OPS_ROLES } from "@/lib/types";

export async function GET() {
  const auth = await requireRole(OPS_ROLES);
  if ("response" in auth) return auth.response;

  const summary = buildReconciliationSummary();
  return NextResponse.json(summary);
}
