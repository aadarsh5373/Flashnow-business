import { NextResponse } from "next/server";
import { z } from "zod";
import { recordAuditEvent } from "@/lib/audit";
import { requireRole } from "@/lib/auth";
import { getDb, saveDb } from "@/lib/dataStore";
import { OPS_ROLES } from "@/lib/types";

const ReviewSchema = z.object({
  decision: z.enum(["APPROVED", "CHANGES_REQUESTED", "REJECTED", "SUSPENDED"]),
  note: z.string().max(400).optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(OPS_ROLES);
  if ("response" in auth) return auth.response;
  const { id } = await context.params;

  const parsed = ReviewSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid review decision" }, { status: 400 });
  }

  const db = getDb();
  const store = db.stores.find((s) => s.id === id);
  if (!store) return NextResponse.json({ error: "Store not found" }, { status: 404 });

  const prevStatus = store.approvalStatus;
  const now = new Date().toISOString();
  store.approvalStatus = parsed.data.decision;
  store.reviewNote = parsed.data.note ?? null;
  store.reviewedAt = now;
  store.reviewedByUserId = auth.user.id;
  store.isOpen = parsed.data.decision === "APPROVED";
  store.updatedAt = now;

  recordAuditEvent(db, {
    actorUserId: auth.user.id,
    actorName: auth.user.name,
    scope: "STORE",
    scopeKey: store.id,
    diffJson: {
      approvalStatus: { before: prevStatus, after: parsed.data.decision },
    },
    note: parsed.data.note ?? `Store review ${parsed.data.decision}: ${store.storeName}`,
  });

  saveDb(db);

  return NextResponse.json({
    ok: true,
    storeId: store.id,
    approvalStatus: store.approvalStatus,
    isOpen: store.isOpen,
  });
}
