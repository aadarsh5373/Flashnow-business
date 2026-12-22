import { NextResponse } from "next/server";
import { getDb } from "@/lib/dataStore";
import { assertProductionEnv, isDemoMode } from "@/lib/env";

export async function GET() {
  const envCheck = assertProductionEnv();
  const demoMode = isDemoMode();

  let storeCount = 0;
  let riderCount = 0;
  let orderCount = 0;
  try {
    const db = getDb();
    storeCount = db.stores.length;
    riderCount = db.riders.length;
    orderCount = db.orders.length;
  } catch {
    return NextResponse.json({ ok: false, error: "Datastore unreachable" }, { status: 503 });
  }

  return NextResponse.json(
    {
      ok: envCheck.ok,
      service: "flashnow-business",
      mode: demoMode ? "demo-json" : "production-postgres",
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      envIssues: envCheck.errors,
      metrics: {
        stores: storeCount,
        riders: riderCount,
        orders: orderCount,
      },
    },
    { status: envCheck.ok ? 200 : 503 }
  );
}
