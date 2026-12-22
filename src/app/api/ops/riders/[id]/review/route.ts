import { NextResponse } from "next/server";
import { z } from "zod";
import { recordAuditEvent } from "@/lib/audit";
import { requireRole } from "@/lib/auth";
import { getDb, saveDb } from "@/lib/dataStore";
import { OPS_ROLES } from "@/lib/types";

const ReviewRiderSchema = z.object({
  decision: z.enum(["VERIFIED", "REJECTED"]),
  note: z.string().trim().max(400).optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(OPS_ROLES);
  if ("response" in auth) return auth.response;
  const { id } = await context.params;

  const parsed = ReviewRiderSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid KYC decision" }, { status: 400 });
  }

  const db = getDb();
  const rider = db.riders.find((r) => r.id === id);
  if (!rider) {
    return NextResponse.json({ error: "Rider not found" }, { status: 404 });
  }

  const prevStatus = rider.kycStatus;
  const now = new Date().toISOString();
  rider.kycStatus = parsed.data.decision;
  rider.kycReviewNote = parsed.data.note ?? null;
  rider.kycReviewedAt = now;
  rider.kycReviewedByUserId = auth.user.id;
  if (parsed.data.decision === "REJECTED") {
    rider.isOnline = false;
    rider.isOnBreak = false;
  }
  rider.updatedAt = now;

  recordAuditEvent(db, {
    actorUserId: auth.user.id,
    actorName: auth.user.name,
    scope: "VEHICLE",
    scopeKey: rider.id,
    diffJson: {
      kycStatus: { before: prevStatus, after: parsed.data.decision },
    },
    note: parsed.data.note ?? `Rider KYC ${parsed.data.decision}: ${rider.name}`,
  });

  saveDb(db);
  return NextResponse.json({
    ok: true,
    riderId: rider.id,
    kycStatus: rider.kycStatus,
  });
}
