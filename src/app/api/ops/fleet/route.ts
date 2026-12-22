import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { getActiveGlobalRuleConfig, getDb } from "@/lib/dataStore";
import { evaluateRiderCurrentState } from "@/lib/dispatchService";
import { OPS_ROLES } from "@/lib/types";
import { minutesBetween } from "@/lib/utils";

export async function GET() {
  const auth = await requireRole(OPS_ROLES);
  if ("response" in auth) return auth.response;

  const db = getDb();
  const ruleConfig = await getActiveGlobalRuleConfig();

  const riders = await Promise.all(
    db.riders.map(async (r) => {
      const evaluation = await evaluateRiderCurrentState(r.id);
      const batch = r.currentBatchId ? db.batches.find((b) => b.id === r.currentBatchId) : null;
      const jobs = db.dispatchJobs
        .filter((j) => j.riderId === r.id && ["ASSIGNED", "AT_STORE", "PICKED_UP", "DELIVERING"].includes(j.state))
        .map((j) => {
          const ord = db.orders.find((o) => o.id === j.storeOrderId);
          return {
            jobId: j.id,
            orderNumber: ord?.orderNumber ?? j.storeOrderId,
            state: j.state,
            weightKg: ord?.totalWeightKg ?? 0,
            customerLocationUnlocked: j.customerLocationUnlocked,
            isLockedOut: Boolean(j.lockedUntil && new Date(j.lockedUntil).getTime() > Date.now()),
            pickupOtpAttempts: j.pickupOtpAttempts,
          };
        });

      return {
        ...r,
        idleMinutes: batch ? Math.round(minutesBetween(batch.lastOrderAssignedAt)) : 0,
        decision: evaluation?.decision ?? null,
        effectiveMaxWeightKg: evaluation?.effectiveRules.maxWeightKg ?? ruleConfig.rules.maxWeightKg,
        effectiveMaxOrders: evaluation?.effectiveRules.maxOrdersPerBatch ?? ruleConfig.rules.maxOrdersPerBatch,
        activeJobs: jobs,
      };
    })
  );

  const queuedJobs = db.dispatchJobs
    .filter((j) => j.state === "QUEUED")
    .map((j) => {
      const ord = db.orders.find((o) => o.id === j.storeOrderId);
      const st = ord ? db.stores.find((s) => s.id === ord.storeId) : undefined;
      return {
        jobId: j.id,
        orderNumber: ord?.orderNumber ?? j.storeOrderId,
        storeName: st?.storeName ?? "Unknown",
        weightKg: ord?.totalWeightKg ?? 0,
        slotType: ord?.slotType ?? "standard",
        waitingMinutes: Math.round(minutesBetween(j.createdAt)),
      };
    });

  const alerts: Array<{ level: "warn" | "critical"; title: string; detail: string; jobId?: string }> = [];
  for (const j of db.dispatchJobs) {
    if (j.lockedUntil && new Date(j.lockedUntil).getTime() > Date.now()) {
      const ord = db.orders.find((o) => o.id === j.storeOrderId);
      alerts.push({
        level: "critical",
        title: `OTP Lockout on ${ord?.orderNumber ?? j.id}`,
        detail: `${j.pickupOtpAttempts} failed attempts — unlock in Rider Overrides`,
        jobId: j.id,
      });
    }
  }
  for (const r of riders) {
    if (r.decision?.reasonCode === "IDLE_TIMEOUT_RELEASE") {
      alerts.push({
        level: "warn",
        title: `Idle Release Triggered: ${r.name}`,
        detail: r.decision.explanation,
      });
    }
    if (r.decision?.reasonCode === "SLA_URGENCY_OVERRIDE") {
      alerts.push({
        level: "critical",
        title: `SLA Urgency: ${r.name}`,
        detail: r.decision.explanation,
      });
    }
  }

  return NextResponse.json({
    ruleConfig: {
      presetName: ruleConfig.presetName,
      version: ruleConfig.version,
      autoDispatchEnabled: ruleConfig.rules.autoDispatchEnabled,
      updatedAt: ruleConfig.updatedAt,
    },
    stats: {
      onlineRiders: db.riders.filter((r) => r.isOnline).length,
      totalRiders: db.riders.length,
      activeOrders: db.orders.filter((o) => !["DELIVERED", "REJECTED_BY_STORE", "RETURNED"].includes(o.status)).length,
      queuedJobs: queuedJobs.length,
      pendingStores: db.stores.filter((s) => s.approvalStatus === "PENDING_VERIFICATION").length,
      deliveredToday: db.orders.filter(
        (o) => o.status === "DELIVERED" && Date.now() - new Date(o.deliveredAt || o.updatedAt).getTime() <= 86_400_000
      ).length,
    },
    riders,
    queuedJobs,
    alerts,
  });
}
