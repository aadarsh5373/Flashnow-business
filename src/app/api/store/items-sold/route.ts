import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { getDb } from "@/lib/dataStore";
import { STORE_ROLES } from "@/lib/types";

export async function GET() {
  const auth = await requireRole(STORE_ROLES);
  if ("response" in auth) return auth.response;
  const storeId = auth.user.storeId;
  if (!storeId) return NextResponse.json({ error: "No store linked" }, { status: 403 });

  const db = getDb();
  const skuMap = new Map<
    string,
    {
      sku: string;
      productName: string;
      size: string;
      color: string;
      hsnCode: string;
      unitsSold: number;
      returnsCount: number;
      grossSales: number;
      netRevenue: number;
      currentStock: number;
    }
  >();

  const eligibleOrders = db.orders.filter(
    (o) =>
      o.storeId === storeId &&
      !["REJECTED_BY_STORE", "NEW"].includes(o.status)
  );

  for (const order of eligibleOrders) {
    for (const item of order.items) {
      const existing = skuMap.get(item.sku) ?? {
        sku: item.sku,
        productName: item.productName,
        size: item.size,
        color: item.color ?? "Default",
        hsnCode: item.hsnCode,
        unitsSold: 0,
        returnsCount: 0,
        grossSales: 0,
        netRevenue: 0,
        currentStock: item.currentStock,
      };
      existing.unitsSold += item.quantity;
      existing.returnsCount += item.returnedQty;
      const gross = item.quantity * item.unitPrice;
      const retAmt = item.returnedQty * item.unitPrice;
      existing.grossSales += gross;
      existing.netRevenue += gross - retAmt;
      existing.currentStock = item.currentStock;
      skuMap.set(item.sku, existing);
    }
  }

  return NextResponse.json({
    items: Array.from(skuMap.values()).sort((a, b) => b.netRevenue - a.netRevenue),
  });
}
