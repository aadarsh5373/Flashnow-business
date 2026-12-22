import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { getDb } from "@/lib/dataStore";
import { OPS_ROLES } from "@/lib/types";

export async function GET() {
  const auth = await requireRole(OPS_ROLES);
  if ("response" in auth) return auth.response;

  const db = getDb();
  return NextResponse.json({
    auditLogs: db.auditLogs.slice(0, 100),
    decisionLogs: db.decisionLogs.slice(0, 100),
  });
}
