import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { getDb } from "@/lib/dataStore";

export async function GET() {
  const auth = await requireRole(["RIDER"]);
  if ("response" in auth) return auth.response;

  const db = getDb();
  const rider = db.riders.find((r) => r.id === auth.user.riderId || r.userId === auth.user.id);
  if (!rider) return NextResponse.json({ error: "Rider not found" }, { status: 404 });

  const completedJobs = db.dispatchJobs
    .filter((j) => j.riderId === rider.id && j.state === "COMPLETED")
    .map((j) => {
      const order = db.orders.find((o) => o.id === j.storeOrderId);
      const store = order ? db.stores.find((s) => s.id === order.storeId) : undefined;
      return {
        jobId: j.id,
        orderNumber: order?.orderNumber ?? j.storeOrderId,
        storeName: store?.storeName ?? "FlashNow Store",
        weightKg: order?.totalWeightKg ?? 0,
        payoutAmount: j.payoutAmount,
        codAmount: order?.isCod ? order.codAmount : 0,
        completedAt: j.deliveryVerifiedAt ?? j.updatedAt,
      };
    });

  return NextResponse.json({
    totalEarnings: rider.totalEarnings,
    cashInHand: rider.cashInHand,
    completedCount: completedJobs.length,
    history: completedJobs,
  });
}
