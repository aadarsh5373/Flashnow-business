import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { getActiveGlobalRules } from "@/lib/dataStore";
import { evaluateRiderDispatch } from "@/lib/dispatchEngine";
import { DispatchRulesSchema } from "@/lib/rules";
import { OPS_ROLES } from "@/lib/types";

const SimulateSchema = z.object({
  heldWeightKg: z.number().min(0).max(150),
  heldOrderCount: z.number().int().min(0).max(20),
  heldBags: z.number().int().min(0).max(40).default(2),
  minutesSinceLastOrder: z.number().min(0).max(600),
  minEtaMinutes: z.number().min(-60).max(300).default(45),
  maxOrderValue: z.number().min(0).max(200000).default(3500),
  nearbyDeliveryDistanceKm: z.number().min(0.1).max(20).default(3.0),
  hasCandidatePickup: z.boolean().default(true),
  candidateWeightKg: z.number().min(0.1).max(80).default(2.5),
  candidateStoreDistanceKm: z.number().min(0.1).max(25).default(1.2),
  cashInHand: z.number().min(0).max(50000).default(500),
  candidateIsCod: z.boolean().default(false),
  candidateCodAmount: z.number().min(0).max(50000).default(0),
  rulesOverride: DispatchRulesSchema.optional(),
});

export async function POST(req: Request) {
  const auth = await requireRole(OPS_ROLES);
  if ("response" in auth) return auth.response;

  const parsed = SimulateSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid simulator input" }, { status: 400 });
  }

  const s = parsed.data;
  const rules = s.rulesOverride ?? (await getActiveGlobalRules());

  // Build synthetic coordinates corresponding to input distances
  const baseLat = 12.9716;
  const baseLng = 77.6412;
  const kmToDegLat = (km: number) => km / 111.0;

  const perOrderWeight = s.heldOrderCount > 0 ? s.heldWeightKg / s.heldOrderCount : 0;
  const perOrderBags = s.heldOrderCount > 0 ? Math.max(1, Math.round(s.heldBags / s.heldOrderCount)) : 1;

  const heldOrders = Array.from({ length: s.heldOrderCount }).map((_, idx) => ({
    storeOrderId: `sim_ord_${idx + 1}`,
    orderNumber: `SIM-${100 + idx + 1}`,
    storeId: "sim_store_1",
    weightKg: Number(perOrderWeight.toFixed(2)),
    bagCount: perOrderBags,
    orderValue: idx === 0 ? s.maxOrderValue : 2500,
    isCod: false,
    codAmount: 0,
    isFragile: false,
    tryAndBuy: false,
    minutesToPromisedEta: idx === 0 ? s.minEtaMinutes : s.minEtaMinutes + 15,
    customerLocation: {
      lat: baseLat + kmToDegLat(idx === 0 ? s.nearbyDeliveryDistanceKm : s.nearbyDeliveryDistanceKm + 0.8),
      lng: baseLng,
    },
  }));

  const decision = evaluateRiderDispatch(
    {
      riderId: "sim_rider",
      zoneId: "BLR-CENTRAL",
      currentLocation: { lat: baseLat, lng: baseLng },
      cashInHand: s.cashInHand,
      minutesSinceLastOrder: s.minutesSinceLastOrder,
      heldOrders,
      candidatePickup: s.hasCandidatePickup
        ? {
            storeOrderId: "sim_cand",
            orderNumber: "SIM-NEW",
            storeId: "sim_store_1",
            zoneId: "BLR-CENTRAL",
            jobType: "DELIVERY",
            weightKg: s.candidateWeightKg,
            bagCount: 1,
            orderValue: 3200,
            isCod: s.candidateIsCod,
            codAmount: s.candidateCodAmount,
            isFragile: false,
            tryAndBuy: false,
            storeLocation: {
              lat: baseLat + kmToDegLat(s.candidateStoreDistanceKm),
              lng: baseLng,
            },
            customerLocation: {
              lat: baseLat + kmToDegLat(s.candidateStoreDistanceKm + 1.1),
              lng: baseLng,
            },
          }
        : null,
      hasNearbyCandidateWithinWindow: s.hasCandidatePickup,
    },
    rules
  );

  return NextResponse.json({ decision, activeRules: rules });
}
