import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { getDb, saveDb } from "@/lib/dataStore";
import { recalcBatchCounters } from "@/lib/dispatchService";
import { generateId } from "@/lib/security";
import { OPS_ROLES } from "@/lib/types";

const ActionSchema = z.object({
  action: z.enum(["FORCE_DISPATCH", "REASSIGN", "UNLOCK_OTP"]),
  targetRiderId: z.string().optional(),
  note: z.string().optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(OPS_ROLES);
  if ("response" in auth) return auth.response;
  const { id } = await context.params;

  const parsed = ActionSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid override action" }, { status: 400 });
  }

  const db = getDb();
  const job = db.dispatchJobs.find((j) => j.id === id);
  if (!job) return NextResponse.json({ error: "Dispatch job not found" }, { status: 404 });
  const order = db.orders.find((o) => o.id === job.storeOrderId);
  const now = new Date().toISOString();

  if (parsed.data.action === "FORCE_DISPATCH") {
    if (order) {
      order.status = "OUT_FOR_DELIVERY";
      order.updatedAt = now;
    }
    job.state = "DELIVERING";
    job.updatedAt = now;
    const rider = job.riderId ? db.riders.find((r) => r.id === job.riderId) : undefined;
    db.decisionLogs.unshift({
      id: generateId("dec"),
      riderId: rider?.id ?? null,
      riderName: rider?.name ?? null,
      batchId: job.batchId ?? null,
      storeOrderId: order?.id ?? null,
      orderNumber: order?.orderNumber ?? null,
      action: "OPS_OVERRIDE",
      reasonCode: "OPS_FORCE_DISPATCH",
      explanation: `Force-dispatched by ${auth.user.name}. ${parsed.data.note ?? ""}`.trim(),
      snapshotJson: {},
      createdAt: now,
    });
  } else if (parsed.data.action === "UNLOCK_OTP") {
    job.pickupOtpAttempts = 0;
    job.deliveryOtpAttempts = 0;
    job.lockedUntil = null;
    job.updatedAt = now;
  } else if (parsed.data.action === "REASSIGN") {
    if (!parsed.data.targetRiderId) {
      return NextResponse.json({ error: "targetRiderId required" }, { status: 400 });
    }
    const targetRider = db.riders.find((r) => r.id === parsed.data.targetRiderId);
    if (!targetRider) return NextResponse.json({ error: "Target rider not found" }, { status: 404 });

    const prevRiderId = job.riderId;
    job.riderId = targetRider.id;
    if (job.state === "QUEUED") job.state = "ASSIGNED";
    if (order && order.status === "READY_FOR_PICKUP") order.status = "RIDER_ASSIGNED";

    let batch = targetRider.currentBatchId
      ? db.batches.find((b) => b.id === targetRider.currentBatchId && b.status === "COLLECTING")
      : undefined;
    if (!batch) {
      batch = {
        id: generateId("bat"),
        riderId: targetRider.id,
        status: "COLLECTING",
        totalWeightKg: 0,
        orderCount: 0,
        bagCount: 0,
        lastOrderAssignedAt: now,
        createdAt: now,
      };
      db.batches.push(batch);
      targetRider.currentBatchId = batch.id;
    }
    job.batchId = batch.id;
    job.updatedAt = now;

    saveDb(db);
    if (prevRiderId) recalcBatchCounters(prevRiderId);
    recalcBatchCounters(targetRider.id);

    db.decisionLogs.unshift({
      id: generateId("dec"),
      riderId: targetRider.id,
      riderName: targetRider.name,
      batchId: batch.id,
      storeOrderId: order?.id ?? null,
      orderNumber: order?.orderNumber ?? null,
      action: "OPS_OVERRIDE",
      reasonCode: "OPS_MANUAL_REASSIGN",
      explanation: `Manually assigned to ${targetRider.name} by ${auth.user.name}.`,
      snapshotJson: {},
      createdAt: now,
    });
  }

  saveDb(db);
  return NextResponse.json({ ok: true, jobId: job.id, state: job.state });
}
