import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { getDb } from "@/lib/dataStore";
import { OPS_ROLES } from "@/lib/types";

export async function GET() {
  const auth = await requireRole(OPS_ROLES);
  if ("response" in auth) return auth.response;

  const db = getDb();
  const stores = db.stores.map((s) => ({
    ...s,
    bankAccountNumber: undefined,
    orderCount: db.orders.filter((o) => o.storeId === s.id).length,
    gmv: db.orders
      .filter((o) => o.storeId === s.id && o.status !== "REJECTED_BY_STORE")
      .reduce((sum, o) => sum + o.total, 0),
  }));
  return NextResponse.json({ stores });
}
