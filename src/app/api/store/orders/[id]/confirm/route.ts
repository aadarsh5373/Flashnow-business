import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { getActiveGlobalRules, getDb, saveDb } from "@/lib/dataStore";
import { tryAutoAssignQueuedJob } from "@/lib/dispatchService";
import { generateId, generateOtp6, hashOtp } from "@/lib/security";
import { STORE_ROLES } from "@/lib/types";

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(STORE_ROLES);
  if ("response" in auth) return auth.response;
  const { id } = await context.params;

  const db = getDb();
  const order = db.orders.find((o) => o.id === id);
  if (!order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }
  if (order.storeId !== auth.user.storeId) {
    return NextResponse.json({ error: "Forbidden: cross-store access blocked" }, { status: 403 });
  }
  if (!["NEW", "STORE_CONFIRMED"].includes(order.status)) {
    return NextResponse.json(
      { error: `Cannot confirm order in status ${order.status}` },
      { status: 400 }
    );
  }

  const rules = await getActiveGlobalRules();
  const now = new Date();
  const nowIso = now.toISOString();
  const expiresAt = new Date(now.getTime() + rules.otpTtlMinutes * 60_000).toISOString();

  order.status = "READY_FOR_PICKUP";
  order.confirmedAt = order.confirmedAt ?? nowIso;
  order.readyAt = nowIso;
  order.updatedAt = nowIso;
  order.items.forEach((it) => {
    it.checkedOff = true;
  });

  let job = db.dispatchJobs.find((j) => j.storeOrderId === order.id);
  let pickupOtp = generateOtp6();
  const deliveryOtp = generateOtp6();

  if (!job) {
    const jobId = generateId("job");
    job = {
      id: jobId,
      storeOrderId: order.id,
      jobType: "DELIVERY",
      state: "QUEUED",
      pickupOtpHash: hashOtp(pickupOtp, jobId),
      pickupOtpDisplay: pickupOtp,
      pickupOtpExpiresAt: expiresAt,
      pickupOtpAttempts: 0,
      deliveryOtpHash: hashOtp(deliveryOtp, jobId),
      deliveryOtpDisplay: deliveryOtp,
      deliveryOtpExpiresAt: new Date(now.getTime() + 6 * 3600_000).toISOString(),
      deliveryOtpAttempts: 0,
      sequenceOrder: 1,
      customerLocationUnlocked: false,
      payoutAmount: order.slotType === "blitz" ? 70 : 55,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    db.dispatchJobs.push(job);
  } else if (job.pickupOtpDisplay) {
    pickupOtp = job.pickupOtpDisplay;
  } else {
    job.pickupOtpHash = hashOtp(pickupOtp, job.id);
    job.pickupOtpDisplay = pickupOtp;
    job.pickupOtpExpiresAt = expiresAt;
    job.updatedAt = nowIso;
  }

  saveDb(db);

  // Immediately evaluate dispatch engine to match an eligible rider
  const assignment = await tryAutoAssignQueuedJob(job.id);

  return NextResponse.json({
    ok: true,
    orderId: order.id,
    status: order.status,
    jobId: job.id,
    pickupOtp,
    pickupOtpExpiresAt: job.pickupOtpExpiresAt,
    assignment,
  });
}
