import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveGlobalRules, getDb, saveDb } from "@/lib/dataStore";
import { generateId, generateOtp6, hashOtp, verifyWebhookSignature } from "@/lib/security";

const ReturnWebhookSchema = z.object({
  orderId: z.string(),
  storeId: z.string().optional(),
  reason: z.string().min(3),
  returnedSkus: z.array(z.string()).optional(),
});

export async function POST(req: Request) {
  const rawBody = await req.text();
  const sig = req.headers.get("x-flashnow-signature");

  if (!verifyWebhookSignature(rawBody, sig)) {
    return NextResponse.json({ error: "Invalid HMAC signature" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Malformed JSON" }, { status: 400 });
  }

  const parsed = ReturnWebhookSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid return webhook payload" }, { status: 400 });
  }

  const db = getDb();
  const order = db.orders.find(
    (o) =>
      o.orderId === parsed.data.orderId &&
      (!parsed.data.storeId || o.storeId === parsed.data.storeId)
  );
  if (!order) {
    return NextResponse.json({ error: "Matching StoreOrder not found" }, { status: 404 });
  }

  const now = new Date().toISOString();
  order.status = "RETURN_REQUESTED";
  order.returnReason = parsed.data.reason;
  order.returnQcStatus = "PENDING";
  order.returnRequestedAt = now;
  order.updatedAt = now;
  order.items.forEach((it) => {
    if (!parsed.data.returnedSkus || parsed.data.returnedSkus.includes(it.sku)) {
      it.returnedQty = it.quantity;
    }
  });

  const rules = await getActiveGlobalRules();
  let reverseJobId: string | null = null;
  if (rules.reverseReturnBundlingEnabled) {
    reverseJobId = generateId("rjob");
    const otp = generateOtp6();
    db.dispatchJobs.push({
      id: reverseJobId,
      storeOrderId: order.id,
      jobType: "REVERSE_PICKUP",
      state: "QUEUED",
      pickupOtpHash: hashOtp(otp, reverseJobId),
      pickupOtpDisplay: otp,
      pickupOtpExpiresAt: new Date(Date.now() + rules.otpTtlMinutes * 60_000).toISOString(),
      pickupOtpAttempts: 0,
      deliveryOtpAttempts: 0,
      sequenceOrder: 1,
      customerLocationUnlocked: true,
      payoutAmount: 50,
      createdAt: now,
      updatedAt: now,
    });
  }

  saveDb(db);
  return NextResponse.json({
    ok: true,
    storeOrderId: order.id,
    status: order.status,
    reverseJobId,
  });
}
