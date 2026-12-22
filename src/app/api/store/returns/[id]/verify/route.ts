import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { getDb, saveDb } from "@/lib/dataStore";
import { generateTaxInvoiceForOrder } from "@/lib/dispatchService";
import { STORE_ROLES } from "@/lib/types";

const VerifyReturnSchema = z.object({
  decision: z.enum(["QC_PASSED", "QC_FAILED"]),
  note: z.string().optional(),
  /** Optional item-level return quantities for partial Try & Buy returns */
  items: z
    .array(
      z.object({
        itemId: z.string(),
        returnedQty: z.number().int().min(0),
      })
    )
    .optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(STORE_ROLES);
  if ("response" in auth) return auth.response;
  const { id } = await context.params;

  const parsed = VerifyReturnSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid QC decision" }, { status: 400 });
  }

  const db = getDb();
  const order = db.orders.find((o) => o.id === id);
  if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });
  if (order.storeId !== auth.user.storeId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const now = new Date().toISOString();
  order.returnQcStatus = parsed.data.decision;
  order.returnVerifiedAt = now;
  order.updatedAt = now;

  if (parsed.data.items && parsed.data.items.length > 0) {
    for (const entry of parsed.data.items) {
      const line = order.items.find((it) => it.id === entry.itemId);
      if (line) {
        line.returnedQty = Math.min(line.quantity, Math.max(0, entry.returnedQty));
      }
    }
  } else if (parsed.data.decision === "QC_PASSED") {
    // If no item breakdown passed and no item was previously flagged, mark all items returned (legacy full-return flow)
    const hasReturnedQty = order.items.some((it) => it.returnedQty > 0);
    if (!hasReturnedQty) {
      for (const it of order.items) {
        it.returnedQty = it.quantity;
      }
    }
  }

  const totalOrderedQty = order.items.reduce((s, it) => s + it.quantity, 0);
  const totalReturnedQty = order.items.reduce((s, it) => s + it.returnedQty, 0);
  const isFullReturn = totalOrderedQty > 0 && totalReturnedQty >= totalOrderedQty;

  let creditNote = null;
  if (parsed.data.decision === "QC_PASSED" && totalReturnedQty > 0) {
    order.status = isFullReturn ? "RETURNED" : "DELIVERED";
    creditNote = generateTaxInvoiceForOrder(order, "CREDIT_NOTE");
  }

  saveDb(db);
  return NextResponse.json({
    ok: true,
    orderId: order.id,
    status: order.status,
    returnQcStatus: order.returnQcStatus,
    isPartialReturn: !isFullReturn && totalReturnedQty > 0,
    totalReturnedQty,
    creditNote,
  });
}
