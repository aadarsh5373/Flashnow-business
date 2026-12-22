import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { getDb } from "@/lib/dataStore";
import { evaluateRiderCurrentState, serializeRiderStop } from "@/lib/dispatchService";
import { minutesBetween } from "@/lib/utils";

export async function GET() {
  const auth = await requireRole(["RIDER"]);
  if ("response" in auth) return auth.response;

  const db = getDb();
  const rider = db.riders.find(
    (r) => r.id === auth.user.riderId || r.userId === auth.user.id
  );
  if (!rider) {
    return NextResponse.json({ error: "Rider profile not found" }, { status: 404 });
  }

  const activeJobs = db.dispatchJobs
    .filter(
      (j) =>
        j.riderId === rider.id &&
        ["ASSIGNED", "AT_STORE", "PICKED_UP", "DELIVERING"].includes(j.state)
    )
    .sort((a, b) => a.sequenceOrder - b.sequenceOrder);

  const stops = activeJobs
    .map((j) => serializeRiderStop(j.id))
    .filter((s): s is NonNullable<typeof s> => Boolean(s));

  const evaluation = await evaluateRiderCurrentState(rider.id);
  const batch = rider.currentBatchId
    ? db.batches.find((b) => b.id === rider.currentBatchId)
    : null;

  const idleMinutes = batch
    ? Math.round(minutesBetween(batch.lastOrderAssignedAt))
    : 0;

  return NextResponse.json({
    rider: {
      id: rider.id,
      name: rider.name,
      email: rider.email,
      phone: rider.phone,
      vehicleType: rider.vehicleType,
      vehicleRegNo: rider.vehicleRegNo,
      zoneId: rider.zoneId,
      isOnline: rider.isOnline,
      isOnBreak: rider.isOnBreak,
      cashInHand: rider.cashInHand,
      kycStatus: rider.kycStatus,
      totalEarnings: rider.totalEarnings,
      currentLat: rider.currentLat,
      currentLng: rider.currentLng,
    },
    hud: {
      heldWeightKg: evaluation?.decision.metrics.heldWeightKg ?? 0,
      maxWeightKg: evaluation?.effectiveRules.maxWeightKg ?? 10,
      weightFillPercent: evaluation?.decision.metrics.weightFillPercent ?? 0,
      heldOrderCount: evaluation?.decision.metrics.heldOrderCount ?? 0,
      maxOrdersPerBatch: evaluation?.effectiveRules.maxOrdersPerBatch ?? 4,
      heldBags: evaluation?.decision.metrics.heldBags ?? 0,
      maxBagsPerRider: evaluation?.effectiveRules.maxBagsPerRider ?? 6,
      idleMinutes,
      idleLimitMinutes: evaluation?.effectiveRules.idleWaitMinutes ?? 120,
      activeBadges: [
        evaluation?.effectiveRules.nearbyDeliveryPriorityEnabled ? "Nearby Priority ON" : null,
        evaluation?.effectiveRules.slaUrgencyOverrideEnabled ? "SLA Guard ON" : null,
        evaluation?.effectiveRules.weightBatchingEnabled ? "Weight Cap ON" : null,
        evaluation?.effectiveRules.pickupOtpRequired ? "Pickup OTP Required" : null,
        evaluation?.effectiveRules.autoDispatchEnabled === false ? "Manual Dispatch Mode" : null,
      ].filter(Boolean),
    },
    decision: evaluation?.decision ?? null,
    stops,
  });
}
