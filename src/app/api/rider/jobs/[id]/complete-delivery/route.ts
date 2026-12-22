import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { getActiveGlobalRules, getDb, saveDb } from "@/lib/dataStore";
import { generateTaxInvoiceForOrder, recalcBatchCounters } from "@/lib/dispatchService";
import { verifyOtpHash } from "@/lib/security";

const CompleteDeliverySchema = z.object({
  otp: z.string().optional(),
  codCollected: z.boolean().optional(),
  instantReturnReason: z.string().optional(),
  /** Item-level Try & Buy partial return support (Knot / Zilo style) */
  returnedItems: z
    .array(
      z.object({
        itemId: z.string(),
        returnedQty: z.number().int().min(1),
        reason: z.string().trim().min(2).max(200).optional(),
      })
    )
    .optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["RIDER"]);
  if ("response" in auth) return auth.response;
  const { id } = await context.params;

  const parsed = CompleteDeliverySchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid delivery payload" }, { status: 400 });
  }

  const db = getDb();
  const rider = db.riders.find((r) => r.id === auth.user.riderId || r.userId === auth.user.id);
  const job = db.dispatchJobs.find((j) => j.id === id);
  if (!job || !rider) return NextResponse.json({ error: "Job not found" }, { status: 404 });
  if (job.riderId !== rider.id) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (!job.customerLocationUnlocked) {
    return NextResponse.json({ error: "Cannot deliver before Pickup OTP verification" }, { status: 400 });
  }

  const rules = await getActiveGlobalRules();
  if (rules.deliveryOtpRequired) {
    const otp = parsed.data.otp?.trim() ?? "";
    if (!/^\d{6}$/.test(otp)) {
      return NextResponse.json({ error: "Enter the 6-digit Customer Delivery OTP" }, { status: 400 });
    }
    if (!job.deliveryOtpHash || !verifyOtpHash(otp, job.id, job.deliveryOtpHash)) {
      job.deliveryOtpAttempts += 1;
      saveDb(db);
      return NextResponse.json({ error: "Invalid Delivery OTP" }, { status: 400 });
    }
  }

  const now = new Date().toISOString();
  job.deliveryVerifiedAt = now;
  job.state = "COMPLETED";
  job.updatedAt = now;

  const order = db.orders.find((o) => o.id === job.storeOrderId);
  let invoice = null;
  if (order) {
    order.deliveredAt = now;
    order.updatedAt = now;
    const returnedList = parsed.data.returnedItems ?? [];
    if (returnedList.length > 0) {
      for (const ret of returnedList) {
        const line = order.items.find((it) => it.id === ret.itemId);
        if (line) {
          line.returnedQty = Math.min(line.quantity, ret.returnedQty);
        }
      }
      order.status = "RETURN_REQUESTED";
      order.returnReason =
        parsed.data.instantReturnReason ||
        returnedList.map((r) => r.reason).filter(Boolean).join("; ") ||
        "Doorstep Try & Buy partial return";
      order.returnQcStatus = "PENDING";
      order.returnRequestedAt = now;
    } else if (parsed.data.instantReturnReason) {
      order.status = "RETURN_REQUESTED";
      order.returnReason = parsed.data.instantReturnReason;
      order.returnQcStatus = "PENDING";
      order.returnRequestedAt = now;
      if (order.items[0]) order.items[0].returnedQty = 1;
    } else {
      order.status = "DELIVERED";
    }
    const keptTotal = order.items.reduce(
      (sum, it) => sum + Math.max(0, it.quantity - it.returnedQty) * it.unitPrice,
      0
    );
    const codDue =
      returnedList.length > 0
        ? Math.max(
            0,
            keptTotal -
              (order.storeDiscount ?? order.discount) -
              (order.flashnowDiscount ?? 0) +
              order.deliveryFee
          )
        : order.codAmount;
    if (order.isCod && parsed.data.codCollected !== false) {
      rider.cashInHand = Number((rider.cashInHand + codDue).toFixed(2));
    }
    invoice = generateTaxInvoiceForOrder(order, "TAX_INVOICE");
  }

  rider.totalEarnings = Number((rider.totalEarnings + job.payoutAmount).toFixed(2));
  saveDb(db);
  recalcBatchCounters(rider.id);

  return NextResponse.json({
    ok: true,
    orderStatus: order?.status,
    payoutEarned: job.payoutAmount,
    cashInHand: rider.cashInHand,
    invoiceNumber: invoice?.invoiceNumber ?? null,
  });
}
