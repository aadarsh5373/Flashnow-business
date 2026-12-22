import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { getDb } from "@/lib/dataStore";
import { serializeStoreOrder } from "@/lib/dispatchService";
import { STORE_ROLES } from "@/lib/types";

export async function GET(req: Request) {
  const auth = await requireRole(STORE_ROLES);
  if ("response" in auth) return auth.response;
  const storeId = auth.user.storeId;
  if (!storeId) {
    return NextResponse.json({ error: "No store linked" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const tab = searchParams.get("tab") || "all";

  const db = getDb();
  let orders = db.orders
    .filter((o) => o.storeId === storeId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  if (tab === "new") orders = orders.filter((o) => o.status === "NEW");
  else if (tab === "packing") orders = orders.filter((o) => o.status === "STORE_CONFIRMED");
  else if (tab === "ready") orders = orders.filter((o) => o.status === "READY_FOR_PICKUP");
  else if (tab === "assigned")
    orders = orders.filter((o) => ["RIDER_ASSIGNED", "RIDER_AT_STORE"].includes(o.status));
  else if (tab === "transit")
    orders = orders.filter((o) =>
      ["PICKED_UP", "HELD_WAIT_BATCH", "OUT_FOR_DELIVERY", "DOORSTEP_TRIAL"].includes(o.status)
    );
  else if (tab === "completed") orders = orders.filter((o) => o.status === "DELIVERED");
  else if (tab === "returns")
    orders = orders.filter((o) => ["RETURN_REQUESTED", "RETURNED"].includes(o.status));
  else if (tab === "rejected") orders = orders.filter((o) => o.status === "REJECTED_BY_STORE");

  return NextResponse.json({
    orders: orders.map(serializeStoreOrder),
  });
}
