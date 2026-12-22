import { NextResponse } from "next/server";
import { getSessionFromCookies } from "@/lib/auth";
import { getDb, saveDb } from "@/lib/dataStore";
import { evaluateRiderCurrentState, tryAutoAssignQueuedJob } from "@/lib/dispatchService";
import { generateId } from "@/lib/security";
import { OPS_ROLES } from "@/lib/types";

/**
 * Periodic 60-second background dispatch ticker.
 * Checks idle-timeout auto-releases, SLA urgency overrides, and queued pickups.
 * Requires either a valid CRON_SECRET Bearer token or an authenticated Team Ops session.
 */
export async function POST(req: Request) {
  const authHeader = req.headers.get("authorization");
  const expected = process.env.CRON_SECRET;
  const hasValidCronToken = Boolean(expected && authHeader === `Bearer ${expected}`);

  if (!hasValidCronToken) {
    const session = await getSessionFromCookies();
    if (!session || !OPS_ROLES.includes(session.role)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const db = getDb();
  const actions: Array<{ riderId?: string; jobId?: string; reasonCode: string; explanation: string }> = [];
  const now = new Date().toISOString();

  // 1. Evaluate all online riders holding parcels
  for (const rider of db.riders.filter((r) => r.isOnline && !r.isOnBreak)) {
    const evalRes = await evaluateRiderCurrentState(rider.id);
    if (!evalRes) continue;
    if (
      evalRes.decision.action === "GO_FOR_DELIVERY" &&
      ["IDLE_TIMEOUT_RELEASE", "SLA_URGENCY_OVERRIDE", "SINGLE_ORDER_MAX_HOLD"].includes(
        evalRes.decision.reasonCode
      )
    ) {
      const batch = rider.currentBatchId
        ? db.batches.find((b) => b.id === rider.currentBatchId)
        : undefined;
      if (batch && batch.status === "COLLECTING") {
        batch.status = "OUT_FOR_DELIVERY";
        batch.releasedAt = now;
        batch.releaseReasonCode = evalRes.decision.reasonCode;
        batch.releaseExplanation = evalRes.decision.explanation;
        db.decisionLogs.unshift({
          id: generateId("dec"),
          riderId: rider.id,
          riderName: rider.name,
          batchId: batch.id,
          action: "GO_FOR_DELIVERY",
          reasonCode: evalRes.decision.reasonCode,
          explanation: evalRes.decision.explanation,
          snapshotJson: evalRes.decision.metrics,
          createdAt: now,
        });
        actions.push({
          riderId: rider.id,
          reasonCode: evalRes.decision.reasonCode,
          explanation: evalRes.decision.explanation,
        });
      }
    }
  }
  saveDb(db);

  // 2. Try assigning any queued jobs
  const queued = db.dispatchJobs.filter((j) => j.state === "QUEUED");
  for (const job of queued) {
    const res = await tryAutoAssignQueuedJob(job.id);
    if (res.assigned) {
      actions.push({
        jobId: job.id,
        riderId: res.riderId,
        reasonCode: "TICK_AUTO_ASSIGNED",
        explanation: res.reason,
      });
    }
  }

  return NextResponse.json({ ok: true, checkedAt: now, actions });
}
