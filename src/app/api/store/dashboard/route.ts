import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { getDb } from "@/lib/dataStore";
import { STORE_ROLES } from "@/lib/types";

export async function GET(req: Request) {
  const auth = await requireRole(STORE_ROLES);
  if ("response" in auth) return auth.response;
  const storeId = auth.user.storeId;
  if (!storeId) {
    return NextResponse.json({ error: "No retail store linked to account" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const range = searchParams.get("range") || "month"; // today | week | month

  const db = getDb();
  const store = db.stores.find((s) => s.id === storeId);
  if (!store) {
    return NextResponse.json({ error: "Store not found" }, { status: 404 });
  }

  const storeOrders = db.orders.filter((o) => o.storeId === storeId);
  const now = Date.now();
  const dayMs = 86_400_000;
  const rangeMs = range === "today" ? dayMs : range === "week" ? 7 * dayMs : 30 * dayMs;

  const inWindow = (iso: string) => now - new Date(iso).getTime() <= rangeMs;
  const isDelivered = (o: (typeof storeOrders)[number]) =>
    o.status === "DELIVERED" || o.status === "RETURN_REQUESTED" || o.status === "RETURNED";

  const dailyRevenue = storeOrders
    .filter((o) => isDelivered(o) && now - new Date(o.createdAt).getTime() <= dayMs)
    .reduce((s, o) => s + o.total, 0);

  const weeklyRevenue = storeOrders
    .filter((o) => isDelivered(o) && now - new Date(o.createdAt).getTime() <= 7 * dayMs)
    .reduce((s, o) => s + o.total, 0);

  const monthlyRevenue = storeOrders
    .filter((o) => isDelivered(o) && now - new Date(o.createdAt).getTime() <= 30 * dayMs)
    .reduce((s, o) => s + o.total, 0);

  const filteredOrders = storeOrders.filter((o) => inWindow(o.createdAt));
  const deliveredInRange = filteredOrders.filter(isDelivered);
  const rangeRevenue = deliveredInRange.reduce((s, o) => s + o.total, 0);
  const aov = deliveredInRange.length > 0 ? Math.round(rangeRevenue / deliveredInRange.length) : 0;

  const returnsCount = storeOrders.filter(
    (o) => o.status === "RETURN_REQUESTED" || o.status === "RETURNED"
  ).length;
  const totalDeliveredAll = storeOrders.filter(isDelivered).length;
  const returnRatePercent =
    totalDeliveredAll > 0 ? Number(((returnsCount / totalDeliveredAll) * 100).toFixed(1)) : 0;

  const pendingOrders = storeOrders.filter((o) =>
    ["NEW", "STORE_CONFIRMED", "READY_FOR_PICKUP", "RIDER_ASSIGNED", "RIDER_AT_STORE"].includes(o.status)
  ).length;

  const pendingPayout = db.settlements
    .filter((s) => s.storeId === storeId && s.status !== "PAID")
    .reduce((sum, s) => sum + s.netPayable, 0);

  // Build 7-day trend chart
  const trendData: Array<{ day: string; revenue: number; orders: number }> = [];
  for (let i = 6; i >= 0; i--) {
    const start = now - (i + 1) * dayMs;
    const end = now - i * dayMs;
    const d = new Date(end);
    const label = d.toLocaleDateString("en-IN", { weekday: "short" });
    const dayOrders = storeOrders.filter((o) => {
      const t = new Date(o.createdAt).getTime();
      return t >= start && t <= end;
    });
    const rev = dayOrders.filter((o) => o.status !== "REJECTED_BY_STORE").reduce((s, o) => s + o.total, 0);
    trendData.push({ day: label, revenue: Math.round(rev), orders: dayOrders.length });
  }

  const statusBreakdown = [
    { name: "New", value: storeOrders.filter((o) => o.status === "NEW").length, color: "#F01E44" },
    {
      name: "Ready / Assigned",
      value: storeOrders.filter((o) =>
        ["STORE_CONFIRMED", "READY_FOR_PICKUP", "RIDER_ASSIGNED", "RIDER_AT_STORE"].includes(o.status)
      ).length,
      color: "#161616",
    },
    {
      name: "In Transit",
      value: storeOrders.filter((o) =>
        ["PICKED_UP", "HELD_WAIT_BATCH", "OUT_FOR_DELIVERY", "DOORSTEP_TRIAL"].includes(o.status)
      ).length,
      color: "#A31630",
    },
    {
      name: "Delivered",
      value: storeOrders.filter((o) => o.status === "DELIVERED").length,
      color: "#8B857B",
    },
    {
      name: "Returns / Rej",
      value: storeOrders.filter((o) =>
        ["RETURN_REQUESTED", "RETURNED", "REJECTED_BY_STORE"].includes(o.status)
      ).length,
      color: "#D97757",
    },
  ].filter((x) => x.value > 0);

  return NextResponse.json({
    store: {
      id: store.id,
      storeName: store.storeName,
      companyName: store.companyName,
      storeCode: store.storeCode,
      isOpen: store.isOpen,
      gstNumber: store.gstNumber,
      approvalStatus: store.approvalStatus,
    },
    range,
    kpis: {
      dailyRevenue: Math.round(dailyRevenue),
      weeklyRevenue: Math.round(weeklyRevenue),
      monthlyRevenue: Math.round(monthlyRevenue),
      aov,
      totalOrders: filteredOrders.length,
      completedOrders: deliveredInRange.length,
      pendingOrders,
      returnRatePercent,
      pendingPayout: Number(pendingPayout.toFixed(2)),
      newAlerts: storeOrders.filter((o) => o.status === "NEW").length,
      readyOtpCount: storeOrders.filter((o) =>
        ["READY_FOR_PICKUP", "RIDER_ASSIGNED", "RIDER_AT_STORE"].includes(o.status)
      ).length,
    },
    trendData,
    statusBreakdown,
  });
}
