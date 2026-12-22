import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { getDb, saveDb } from "@/lib/dataStore";
import { STORE_ROLES } from "@/lib/types";

const RejectSchema = z.object({
  reason: z.string().min(4, "Provide a rejection reason"),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(STORE_ROLES);
  if ("response" in auth) return auth.response;
  const { id } = await context.params;

  const body = await req.json();
  const parsed = RejectSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Rejection reason required (min 4 chars)" }, { status: 400 });
  }

  const db = getDb();
  const order = db.orders.find((o) => o.id === id);
  if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });
  if (order.storeId !== auth.user.storeId) {
    return NextResponse.json({ error: "Forbidden: cross-store access blocked" }, { status: 403 });
  }
  if (!["NEW", "STORE_CONFIRMED", "READY_FOR_PICKUP"].includes(order.status)) {
    return NextResponse.json({ error: "Order can no longer be rejected by store" }, { status: 400 });
  }

  const now = new Date().toISOString();
  order.status = "REJECTED_BY_STORE";
  order.rejectionReason = parsed.data.reason.trim();
  order.rejectedAt = now;
  order.updatedAt = now;

  const job = db.dispatchJobs.find((j) => j.storeOrderId === order.id);
  if (job && !job.pickupVerifiedAt) {
    job.state = "CANCELLED";
    job.updatedAt = now;
  }

  saveDb(db);
  return NextResponse.json({ ok: true, orderId: order.id, status: order.status });
}
