import type { DispatchRules } from "./rules";
import type { DispatchAction, DispatchJobType } from "./types";
import { angleDifferenceDeg, bearingDegrees, estimateDetourMinutes, haversineKm, type LatLng } from "./geo";

export interface HeldOrderInput {
  storeOrderId: string;
  orderNumber: string;
  storeId: string;
  weightKg: number;
  bagCount: number;
  orderValue: number;
  isCod: boolean;
  codAmount: number;
  isFragile: boolean;
  tryAndBuy: boolean;
  minutesToPromisedEta: number;
  customerLocation: LatLng;
}

export interface CandidatePickupInput {
  storeOrderId: string;
  orderNumber: string;
  storeId: string;
  zoneId: string;
  jobType: DispatchJobType;
  weightKg: number;
  bagCount: number;
  orderValue: number;
  isCod: boolean;
  codAmount: number;
  isFragile: boolean;
  tryAndBuy: boolean;
  storeLocation: LatLng;
  customerLocation: LatLng;
}

export interface RiderDispatchInput {
  riderId: string;
  zoneId: string;
  currentLocation: LatLng;
  cashInHand: number;
  minutesSinceLastOrder: number;
  heldOrders: HeldOrderInput[];
  candidatePickup?: CandidatePickupInput | null;
  hasNearbyCandidateWithinWindow?: boolean;
}

export interface DispatchDecision {
  action: DispatchAction;
  reasonCode: string;
  explanation: string;
  recommendedStopOrder: string[];
  metrics: {
    heldOrderCount: number;
    heldWeightKg: number;
    heldBags: number;
    weightFillPercent: number;
    remainingWeightKg: number;
    minutesSinceLastOrder: number;
    maxWeightKg: number;
    maxOrdersPerBatch: number;
  };
}

export interface CandidateEligibilityResult {
  eligible: boolean;
  failedRule?: string;
  reason: string;
  distanceToStoreKm?: number;
}

export function checkCandidatePickupEligibility(
  rider: RiderDispatchInput,
  candidate: CandidatePickupInput,
  rules: DispatchRules
): CandidateEligibilityResult {
  const heldOrderCount = rider.heldOrders.length;
  const heldWeightKg = rider.heldOrders.reduce((s, o) => s + o.weightKg, 0);
  const heldBags = rider.heldOrders.reduce((s, o) => s + o.bagCount, 0);
  const heldTryAndBuy = rider.heldOrders.filter((o) => o.tryAndBuy).length;
  const heldStoreIds = new Set(rider.heldOrders.map((o) => o.storeId));

  // Reverse return bundling gate
  if (candidate.jobType === "REVERSE_PICKUP" && !rules.reverseReturnBundlingEnabled) {
    return {
      eligible: false,
      failedRule: "REVERSE_RETURN_BUNDLING_OFF",
      reason: "Reverse return bundling is disabled by Team Operations.",
    };
  }

  // Multi-store consolidation gate
  if (
    !rules.multiStoreConsolidationEnabled &&
    heldStoreIds.size > 0 &&
    !heldStoreIds.has(candidate.storeId)
  ) {
    return {
      eligible: false,
      failedRule: "MULTI_STORE_DISABLED",
      reason: `Multi-store consolidation is OFF; rider already holds parcels from another store.`,
    };
  }

  // Weight cap gate
  if (rules.weightBatchingEnabled) {
    const projectedWeight = Number((heldWeightKg + candidate.weightKg).toFixed(2));
    if (projectedWeight > rules.maxWeightKg) {
      return {
        eligible: false,
        failedRule: "MAX_WEIGHT_EXCEEDED",
        reason: `Adding ${candidate.weightKg} kg exceeds cap (${projectedWeight} / ${rules.maxWeightKg} kg).`,
      };
    }
  }

  // Max bags gate
  if (rules.maxBagsEnabled && heldBags + candidate.bagCount > rules.maxBagsPerRider) {
    return {
      eligible: false,
      failedRule: "MAX_BAGS_EXCEEDED",
      reason: `Adding ${candidate.bagCount} bag(s) exceeds cap (${heldBags + candidate.bagCount} / ${rules.maxBagsPerRider}).`,
    };
  }

  // Order count gate
  if (rules.orderCountBatchingEnabled && heldOrderCount + 1 > rules.maxOrdersPerBatch) {
    return {
      eligible: false,
      failedRule: "MAX_ORDERS_EXCEEDED",
      reason: `Batch already at max order count (${heldOrderCount} / ${rules.maxOrdersPerBatch}).`,
    };
  }

  // Pickup distance gate
  const distToStoreKm = haversineKm(rider.currentLocation, candidate.storeLocation);
  if (distToStoreKm > rules.maxPickupRadiusKm) {
    return {
      eligible: false,
      failedRule: "OUTSIDE_PICKUP_RADIUS",
      reason: `Store is ${distToStoreKm} km away (limit ${rules.maxPickupRadiusKm} km).`,
      distanceToStoreKm: distToStoreKm,
    };
  }

  // Zone / corridor angle gate
  if (rules.zoneCorridorEnabled && rider.heldOrders.length > 0) {
    if (candidate.zoneId && rider.zoneId && candidate.zoneId !== rider.zoneId) {
      return {
        eligible: false,
        failedRule: "ZONE_MISMATCH",
        reason: `Order zone ${candidate.zoneId} does not match rider zone ${rider.zoneId}.`,
        distanceToStoreKm: distToStoreKm,
      };
    }

    const firstHeld = rider.heldOrders[0];
    const currentBearing = bearingDegrees(rider.currentLocation, firstHeld.customerLocation);
    const candidateBearing = bearingDegrees(rider.currentLocation, candidate.customerLocation);
    const deltaAngle = angleDifferenceDeg(currentBearing, candidateBearing);
    if (deltaAngle > rules.corridorMaxAngleDeg) {
      return {
        eligible: false,
        failedRule: "CORRIDOR_ANGLE_EXCEEDED",
        reason: `Delivery corridor differs by ${Math.round(deltaAngle)}° (max ${rules.corridorMaxAngleDeg}°).`,
        distanceToStoreKm: distToStoreKm,
      };
    }
  }

  // Fragile / delicate stacking guard
  if (rules.fragileGuardEnabled) {
    const holdsFragile = rider.heldOrders.some((o) => o.isFragile);
    if ((holdsFragile && candidate.weightKg >= 4) || (candidate.isFragile && heldWeightKg >= 6)) {
      return {
        eligible: false,
        failedRule: "FRAGILE_STACK_GUARD",
        reason: `Fragile guard prevents stacking heavy parcel (${candidate.weightKg} kg) with delicate items.`,
        distanceToStoreKm: distToStoreKm,
      };
    }
  }

  // Doorstep trial (Try & Buy) concurrent limit
  if (rules.tryAndBuyCapEnabled && candidate.tryAndBuy) {
    if (heldTryAndBuy + 1 > rules.maxTryAndBuyPerBatch) {
      return {
        eligible: false,
        failedRule: "TRY_AND_BUY_CAP",
        reason: `Batch already has ${heldTryAndBuy} Try & Buy trial(s) (limit ${rules.maxTryAndBuyPerBatch}).`,
        distanceToStoreKm: distToStoreKm,
      };
    }
  }

  // COD cash-in-hand cap
  if (rules.codCapEnabled && candidate.isCod) {
    const projectedCod = rider.cashInHand + rider.heldOrders.reduce((s, o) => s + (o.isCod ? o.codAmount : 0), 0) + candidate.codAmount;
    if (projectedCod > rules.codCashInHandCap) {
      return {
        eligible: false,
        failedRule: "COD_CAP_EXCEEDED",
        reason: `Projected COD ₹${projectedCod} exceeds cash-in-hand cap ₹${rules.codCashInHandCap}.`,
        distanceToStoreKm: distToStoreKm,
      };
    }
  }

  return {
    eligible: true,
    reason: `Fits remaining capacity (${(rules.maxWeightKg - (heldWeightKg + candidate.weightKg)).toFixed(1)} kg spare after pickup, ${distToStoreKm} km away).`,
    distanceToStoreKm: distToStoreKm,
  };
}

function sortDeliveriesByUrgencyAndProximity(riderLoc: LatLng, orders: HeldOrderInput[]): string[] {
  return [...orders]
    .sort((a, b) => {
      // Prioritize urgent orders first, then nearest to rider
      const aUrgent = a.minutesToPromisedEta <= 20 ? 0 : 1;
      const bUrgent = b.minutesToPromisedEta <= 20 ? 0 : 1;
      if (aUrgent !== bUrgent) return aUrgent - bUrgent;
      return haversineKm(riderLoc, a.customerLocation) - haversineKm(riderLoc, b.customerLocation);
    })
    .map((o) => o.orderNumber);
}

/**
 * Pure, deterministic dispatch & batching rule engine.
 * Evaluates all configured rules in strict priority order:
 *  1. Safety / SLA Override
 *  2. High-Value Solo Lock
 *  3. Max Order Count Reached
 *  4. Max Weight / Bag Capacity Reached
 *  5. Idle / Wait-Time Auto-Release (+ Single-Order Max Hold)
 *  6. Nearby Delivery Interleave
 *  7. Incoming Pickup Eligibility Check
 *  8. Min-order dispatch or HOLD / WAIT_FOR_MORE
 */
export function evaluateRiderDispatch(
  input: RiderDispatchInput,
  rules: DispatchRules
): DispatchDecision {
  const heldOrderCount = input.heldOrders.length;
  const heldWeightKg = Number(input.heldOrders.reduce((s, o) => s + o.weightKg, 0).toFixed(2));
  const heldBags = input.heldOrders.reduce((s, o) => s + o.bagCount, 0);
  const weightFillPercent =
    rules.maxWeightKg > 0 ? Math.min(100, Math.round((heldWeightKg / rules.maxWeightKg) * 100)) : 0;
  const remainingWeightKg = Number(Math.max(0, rules.maxWeightKg - heldWeightKg).toFixed(2));

  const metrics = {
    heldOrderCount,
    heldWeightKg,
    heldBags,
    weightFillPercent,
    remainingWeightKg,
    minutesSinceLastOrder: Math.round(input.minutesSinceLastOrder),
    maxWeightKg: rules.maxWeightKg,
    maxOrdersPerBatch: rules.maxOrdersPerBatch,
  };

  // Master kill switch
  if (!rules.autoDispatchEnabled) {
    return {
      action: "OPS_OVERRIDE",
      reasonCode: "AUTO_DISPATCH_PAUSED",
      explanation: "Global auto-dispatch kill switch is ON. Waiting for manual Ops assignment.",
      recommendedStopOrder: input.heldOrders.map((o) => o.orderNumber),
      metrics,
    };
  }

  // Empty rider — only evaluate incoming pickup
  if (heldOrderCount === 0) {
    if (input.candidatePickup) {
      const check = checkCandidatePickupEligibility(input, input.candidatePickup, rules);
      if (check.eligible) {
        return {
          action: "ASSIGN_PICKUP",
          reasonCode: "IDLE_RIDER_ASSIGNED",
          explanation: `Rider is free — assigning pickup ${input.candidatePickup.orderNumber} (${check.distanceToStoreKm ?? 0} km away, ${input.candidatePickup.weightKg} kg).`,
          recommendedStopOrder: [input.candidatePickup.orderNumber],
          metrics,
        };
      }
      return {
        action: "WAIT_FOR_MORE",
        reasonCode: check.failedRule ?? "CANDIDATE_REJECTED",
        explanation: `Skipped ${input.candidatePickup.orderNumber}: ${check.reason}`,
        recommendedStopOrder: [],
        metrics,
      };
    }
    return {
      action: "WAIT_FOR_MORE",
      reasonCode: "STANDBY_NO_ORDERS",
      explanation: "Online and standing by for new ready-for-pickup orders.",
      recommendedStopOrder: [],
      metrics,
    };
  }

  // 1. SAFETY / SLA OVERRIDE
  if (rules.slaUrgencyOverrideEnabled) {
    const mostUrgent = [...input.heldOrders].sort(
      (a, b) => a.minutesToPromisedEta - b.minutesToPromisedEta
    )[0];
    if (mostUrgent && mostUrgent.minutesToPromisedEta <= rules.slaUrgencyBufferMin) {
      return {
        action: "GO_FOR_DELIVERY",
        reasonCode: "SLA_URGENCY_OVERRIDE",
        explanation: `Order ${mostUrgent.orderNumber} is ${mostUrgent.minutesToPromisedEta}m from promised ETA (SLA buffer ${rules.slaUrgencyBufferMin}m). Releasing immediately.`,
        recommendedStopOrder: sortDeliveriesByUrgencyAndProximity(input.currentLocation, input.heldOrders),
        metrics,
      };
    }
  }

  // 2. HIGH-VALUE SOLO LOCK
  if (rules.highValueSoloLockEnabled) {
    const highVal = input.heldOrders.find((o) => o.orderValue >= rules.highValueSoloThreshold);
    if (highVal) {
      return {
        action: "GO_FOR_DELIVERY",
        reasonCode: "HIGH_VALUE_SOLO_LOCK",
        explanation: `High-value order ${highVal.orderNumber} (₹${highVal.orderValue} ≥ ₹${rules.highValueSoloThreshold}) requires immediate solo delivery.`,
        recommendedStopOrder: [
          highVal.orderNumber,
          ...input.heldOrders.filter((o) => o.orderNumber !== highVal.orderNumber).map((o) => o.orderNumber),
        ],
        metrics,
      };
    }
  }

  // 3. MAX ORDER COUNT REACHED
  if (rules.orderCountBatchingEnabled && heldOrderCount >= rules.maxOrdersPerBatch) {
    return {
      action: "GO_FOR_DELIVERY",
      reasonCode: "MAX_ORDERS_REACHED",
      explanation: `Batch hit max order cap (${heldOrderCount} / ${rules.maxOrdersPerBatch} orders). Dispatching for delivery.`,
      recommendedStopOrder: sortDeliveriesByUrgencyAndProximity(input.currentLocation, input.heldOrders),
      metrics,
    };
  }

  // 4. MAX WEIGHT / BAG CAPACITY REACHED
  if (rules.weightBatchingEnabled) {
    const fillTrigger = (rules.maxWeightKg * rules.dispatchFillPercent) / 100;
    if (heldWeightKg >= rules.maxWeightKg || heldWeightKg >= fillTrigger) {
      return {
        action: "GO_FOR_DELIVERY",
        reasonCode: "WEIGHT_CAPACITY_REACHED",
        explanation: `Bag weight reached ${heldWeightKg} / ${rules.maxWeightKg} kg (${weightFillPercent}% ≥ ${rules.dispatchFillPercent}% fill threshold). Dispatching for delivery.`,
        recommendedStopOrder: sortDeliveriesByUrgencyAndProximity(input.currentLocation, input.heldOrders),
        metrics,
      };
    }
  }
  if (rules.maxBagsEnabled && heldBags >= rules.maxBagsPerRider) {
    return {
      action: "GO_FOR_DELIVERY",
      reasonCode: "MAX_BAGS_REACHED",
      explanation: `Parcel volume reached ${heldBags} / ${rules.maxBagsPerRider} bags. Dispatching for delivery.`,
      recommendedStopOrder: sortDeliveriesByUrgencyAndProximity(input.currentLocation, input.heldOrders),
      metrics,
    };
  }

  // 5. IDLE / WAIT-TIME AUTO-RELEASE
  if (rules.idleAutoReleaseEnabled) {
    if (
      input.minutesSinceLastOrder >= rules.idleWaitMinutes &&
      heldOrderCount >= rules.idleMinOrders
    ) {
      return {
        action: "GO_FOR_DELIVERY",
        reasonCode: "IDLE_TIMEOUT_RELEASE",
        explanation: `No new order for ${Math.round(input.minutesSinceLastOrder)}m (limit ${rules.idleWaitMinutes}m) and rider holds ${heldOrderCount} orders (min ${rules.idleMinOrders}). Auto-releasing for delivery.`,
        recommendedStopOrder: sortDeliveriesByUrgencyAndProximity(input.currentLocation, input.heldOrders),
        metrics,
      };
    }
    if (
      rules.singleOrderMaxHoldEnabled &&
      heldOrderCount === 1 &&
      input.minutesSinceLastOrder >= rules.singleOrderMaxHoldMinutes
    ) {
      return {
        action: "GO_FOR_DELIVERY",
        reasonCode: "SINGLE_ORDER_MAX_HOLD",
        explanation: `Single order ${input.heldOrders[0].orderNumber} waited ${Math.round(input.minutesSinceLastOrder)}m (single-order cap ${rules.singleOrderMaxHoldMinutes}m). Releasing so customer isn't stranded.`,
        recommendedStopOrder: [input.heldOrders[0].orderNumber],
        metrics,
      };
    }
  }

  // 6. NEARBY DELIVERY INTERLEAVE (when rider has a pending/candidate pickup)
  if (rules.nearbyDeliveryPriorityEnabled && input.candidatePickup) {
    const nearbyCandidates = input.heldOrders
      .map((order) => ({
        order,
        distFromRiderKm: haversineKm(input.currentLocation, order.customerLocation),
        detourMin: estimateDetourMinutes(
          input.currentLocation,
          order.customerLocation,
          input.candidatePickup!.storeLocation
        ),
      }))
      .filter(
        (c) =>
          c.distFromRiderKm <= rules.nearbyDeliveryRadiusKm &&
          c.detourMin <= rules.maxDetourMinutes
      )
      .sort((a, b) => a.distFromRiderKm - b.distFromRiderKm);

    if (nearbyCandidates.length > 0) {
      const target = nearbyCandidates[0];
      return {
        action: "DELIVER_NEARBY",
        reasonCode: "NEARBY_DELIVERY_INTERLEAVE",
        explanation: `Nearby delivery detected (${target.distFromRiderKm} km away, +${target.detourMin}m detour ≤ ${rules.maxDetourMinutes}m). Deliver ${target.order.orderNumber} before picking up ${input.candidatePickup.orderNumber}.`,
        recommendedStopOrder: [
          target.order.orderNumber,
          input.candidatePickup.orderNumber,
          ...input.heldOrders
            .filter((o) => o.orderNumber !== target.order.orderNumber)
            .map((o) => o.orderNumber),
        ],
        metrics,
      };
    }
  }

  // 7. INCOMING PICKUP ELIGIBILITY CHECK
  if (input.candidatePickup) {
    const check = checkCandidatePickupEligibility(input, input.candidatePickup, rules);
    if (check.eligible) {
      return {
        action: "ASSIGN_PICKUP",
        reasonCode: "BATCH_PICKUP_ELIGIBLE",
        explanation: `Holding ${heldOrderCount} order(s) (${heldWeightKg} kg). Accepting ${input.candidatePickup.orderNumber} (${input.candidatePickup.weightKg} kg, ${check.distanceToStoreKm ?? 0} km) — ${check.reason}`,
        recommendedStopOrder: [
          input.candidatePickup.orderNumber,
          ...sortDeliveriesByUrgencyAndProximity(input.currentLocation, input.heldOrders),
        ],
        metrics,
      };
    }
  }

  // 8. OTHERWISE: minOrdersMet release or WAIT_FOR_MORE
  if (
    rules.orderCountBatchingEnabled &&
    heldOrderCount >= rules.minOrdersToDispatch &&
    !input.hasNearbyCandidateWithinWindow &&
    input.minutesSinceLastOrder >= rules.waitForMatchMinutes
  ) {
    return {
      action: "GO_FOR_DELIVERY",
      reasonCode: "MIN_ORDERS_MET_RELEASE",
      explanation: `Min batch count met (${heldOrderCount} ≥ ${rules.minOrdersToDispatch} orders) and wait window (${rules.waitForMatchMinutes}m) elapsed. Dispatching now.`,
      recommendedStopOrder: sortDeliveriesByUrgencyAndProximity(input.currentLocation, input.heldOrders),
      metrics,
    };
  }

  const minsUntilIdleRelease = rules.idleAutoReleaseEnabled
    ? Math.max(
        0,
        (heldOrderCount >= rules.idleMinOrders
          ? rules.idleWaitMinutes
          : rules.singleOrderMaxHoldEnabled
            ? rules.singleOrderMaxHoldMinutes
            : rules.idleWaitMinutes) - Math.round(input.minutesSinceLastOrder)
      )
    : null;

  const waitParts: string[] = [];
  if (rules.weightBatchingEnabled) {
    waitParts.push(`${remainingWeightKg} kg more`);
  }
  if (rules.orderCountBatchingEnabled && heldOrderCount < rules.minOrdersToDispatch) {
    waitParts.push(`${rules.minOrdersToDispatch - heldOrderCount} more order(s)`);
  }
  if (minsUntilIdleRelease !== null) {
    waitParts.push(`${minsUntilIdleRelease}m auto-release`);
  }

  return {
    action: "WAIT_FOR_MORE",
    reasonCode: "UNDER_CAPACITY_HOLD",
    explanation: `Holding ${heldOrderCount} order(s) (${heldWeightKg} / ${rules.maxWeightKg} kg) — waiting for ${waitParts.join(" or ") || "next batch trigger"}.`,
    recommendedStopOrder: sortDeliveriesByUrgencyAndProximity(input.currentLocation, input.heldOrders),
    metrics,
  };
}
