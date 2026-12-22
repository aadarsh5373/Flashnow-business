import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { getActiveGlobalRules, getDb, saveDb } from "@/lib/dataStore";
import {
  evaluateRiderCurrentState,
  recalcBatchCounters,
  serializeRiderStop,
} from "@/lib/dispatchService";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/rateLimit";
import { generateId, verifyOtpHash } from "@/lib/security";

const VerifyOtpSchema = z.object({
  otp: z.string().regex(/^\d{6}$/, "Enter the 6-digit Pickup OTP"),
  pickupPhotoUrl: z.string().optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["RIDER"]);
  if ("response" in auth) return auth.response;
  const { id } = await context.params;

  const rl = checkRateLimit(`pickup-otp:${auth.user.id}:${id}`, 15, 5 * 60_000);
  if (!rl.allowed) {
    return rateLimitExceededResponse(
      rl.retryAfterSeconds,
      `Too many OTP attempts. Please wait ${rl.retryAfterSeconds}s.`
    );
  }

  const parsed = VerifyOtpSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a valid 6-digit Pickup OTP" }, { status: 400 });
  }

  const db = getDb();
  const rider = db.riders.find((r) => r.id === auth.user.riderId || r.userId === auth.user.id);
  const job = db.dispatchJobs.find((j) => j.id === id);
  if (!job || !rider) return NextResponse.json({ error: "Dispatch job not found" }, { status: 404 });
  if (job.riderId !== rider.id) {
    return NextResponse.json({ error: "Forbidden: cross-rider access blocked" }, { status: 403 });
  }
  if (job.pickupVerifiedAt) {
    return NextResponse.json({
      ok: true,
      alreadyVerified: true,
      stop: serializeRiderStop(job.id),
    });
  }

  // Lockout check
  if (job.lockedUntil && new Date(job.lockedUntil).getTime() > Date.now()) {
    return NextResponse.json(
      {
        error: `Job locked until ${new Date(job.lockedUntil).toLocaleTimeString("en-IN")} due to too many wrong OTP attempts. Contact Team Operations to unlock.`,
        lockedUntil: job.lockedUntil,
      },
      { status: 423 }
    );
  }

  // Expiry check
  if (new Date(job.pickupOtpExpiresAt).getTime() < Date.now()) {
    return NextResponse.json(
      { error: "Pickup OTP expired. Ask the store manager to regenerate a new OTP." },
      { status: 410 }
    );
  }

  const rules = await getActiveGlobalRules();
  const valid = verifyOtpHash(parsed.data.otp, job.id, job.pickupOtpHash);

  if (!valid) {
    job.pickupOtpAttempts += 1;
    const attemptsLeft = Math.max(0, rules.otpMaxAttempts - job.pickupOtpAttempts);
    if (job.pickupOtpAttempts >= rules.otpMaxAttempts) {
      job.lockedUntil = new Date(Date.now() + rules.otpLockoutMinutes * 60_000).toISOString();
    }
    job.updatedAt = new Date().toISOString();
    saveDb(db);
    return NextResponse.json(
      {
        error:
          attemptsLeft === 0
            ? `Maximum attempts (${rules.otpMaxAttempts}) reached. Job locked and Team Ops alerted.`
            : `Incorrect Pickup OTP. ${attemptsLeft} attempt(s) remaining.`,
        attemptsLeft,
        lockedUntil: job.lockedUntil ?? null,
      },
      { status: attemptsLeft === 0 ? 423 : 400 }
    );
  }

  // ATOMIC UNLOCK: Set pickupVerifiedAt + customerLocationUnlocked = true
  const now = new Date().toISOString();
  job.pickupVerifiedAt = now;
  job.customerLocationUnlocked = true;
  job.state = "PICKED_UP";
  job.lockedUntil = null;
  if (parsed.data.pickupPhotoUrl) job.pickupPhotoUrl = parsed.data.pickupPhotoUrl;
  job.updatedAt = now;

  const order = db.orders.find((o) => o.id === job.storeOrderId);
  if (order) {
    order.status = "PICKED_UP";
    order.pickedUpAt = now;
    order.updatedAt = now;
  }

  const batch = rider.currentBatchId ? db.batches.find((b) => b.id === rider.currentBatchId) : undefined;
  if (batch) {
    batch.lastOrderAssignedAt = now;
  }

  saveDb(db);
  recalcBatchCounters(rider.id);

  // Re-evaluate batch decision immediately after pickup
  const evalResult = await evaluateRiderCurrentState(rider.id);
  if (evalResult && order) {
    if (evalResult.decision.action === "WAIT_FOR_MORE") {
      order.status = "HELD_WAIT_BATCH";
    } else if (evalResult.decision.action === "GO_FOR_DELIVERY") {
      order.status = "OUT_FOR_DELIVERY";
      if (batch) {
        batch.status = "OUT_FOR_DELIVERY";
        batch.releasedAt = now;
        batch.releaseReasonCode = evalResult.decision.reasonCode;
        batch.releaseExplanation = evalResult.decision.explanation;
      }
    }
    db.decisionLogs.unshift({
      id: generateId("dec"),
      riderId: rider.id,
      riderName: rider.name,
      batchId: batch?.id ?? null,
      storeOrderId: order.id,
      orderNumber: order.orderNumber,
      action: evalResult.decision.action,
      reasonCode: evalResult.decision.reasonCode,
      explanation: evalResult.decision.explanation,
      snapshotJson: evalResult.decision.metrics,
      createdAt: now,
    });
    saveDb(db);
  }

  return NextResponse.json({
    ok: true,
    unlocked: true,
    stop: serializeRiderStop(job.id),
    decision: evalResult?.decision ?? null,
  });
}
