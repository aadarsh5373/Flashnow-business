import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { getDb, saveDb } from "@/lib/dataStore";
import { serializeRiderStop } from "@/lib/dispatchService";

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["RIDER"]);
  if ("response" in auth) return auth.response;
  const { id } = await context.params;

  const db = getDb();
  const rider = db.riders.find((r) => r.id === auth.user.riderId || r.userId === auth.user.id);
  const job = db.dispatchJobs.find((j) => j.id === id);
  if (!job || !rider) return NextResponse.json({ error: "Job not found" }, { status: 404 });
  if (job.riderId !== rider.id) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (!job.customerLocationUnlocked) {
    return NextResponse.json({ error: "Verify Pickup OTP first" }, { status: 400 });
  }

  const order = db.orders.find((o) => o.id === job.storeOrderId);
  if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });
  if (!order.tryAndBuy) {
    return NextResponse.json({ error: "Try & Buy is not enabled for this order" }, { status: 400 });
  }

  const now = new Date().toISOString();
  order.status = "DOORSTEP_TRIAL";
  order.trialStartedAt = order.trialStartedAt ?? now;
  order.updatedAt = now;
  job.state = "DELIVERING";
  job.updatedAt = now;
  saveDb(db);

  return NextResponse.json({ ok: true, stop: serializeRiderStop(job.id) });
}
