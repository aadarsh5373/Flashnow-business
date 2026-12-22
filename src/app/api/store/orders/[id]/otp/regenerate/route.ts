import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { getActiveGlobalRules, getDb, saveDb } from "@/lib/dataStore";
import { generateOtp6, hashOtp } from "@/lib/security";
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
  if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });
  if (order.storeId !== auth.user.storeId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const job = db.dispatchJobs.find((j) => j.storeOrderId === order.id);
  if (!job) return NextResponse.json({ error: "Dispatch job not created yet" }, { status: 404 });
  if (job.pickupVerifiedAt) {
    return NextResponse.json({ error: "Cannot regenerate OTP after pickup verification" }, { status: 400 });
  }

  const rules = await getActiveGlobalRules();
  const otp = generateOtp6();
  job.pickupOtpHash = hashOtp(otp, job.id);
  job.pickupOtpDisplay = otp;
  job.pickupOtpExpiresAt = new Date(Date.now() + rules.otpTtlMinutes * 60_000).toISOString();
  job.pickupOtpAttempts = 0;
  job.lockedUntil = null;
  job.updatedAt = new Date().toISOString();
  saveDb(db);

  return NextResponse.json({
    ok: true,
    pickupOtp: otp,
    pickupOtpExpiresAt: job.pickupOtpExpiresAt,
  });
}
