import { z } from "zod";
import type { RuleScope, VehicleType } from "./types";

export const VehicleOverrideSchema = z.object({
  maxWeightKg: z.number().min(1).max(250),
  maxOrders: z.number().int().min(1).max(20),
  maxBags: z.number().int().min(1).max(40),
});

export const DispatchRulesSchema = z.object({
  // Master switch
  autoDispatchEnabled: z.boolean().default(true),

  // Weight & Volume
  weightBatchingEnabled: z.boolean().default(true),
  maxWeightKg: z.number().min(1).max(150).default(10),
  dispatchFillPercent: z.number().min(50).max(100).default(90),
  maxBagsEnabled: z.boolean().default(true),
  maxBagsPerRider: z.number().int().min(1).max(30).default(6),

  // Order Count
  orderCountBatchingEnabled: z.boolean().default(true),
  minOrdersToDispatch: z.number().int().min(1).max(10).default(3),
  maxOrdersPerBatch: z.number().int().min(1).max(12).default(4),
  waitForMatchMinutes: z.number().int().min(0).max(180).default(20),

  // Nearby Interleave
  nearbyDeliveryPriorityEnabled: z.boolean().default(true),
  nearbyDeliveryRadiusKm: z.number().min(0.2).max(10).default(1.5),
  maxDetourMinutes: z.number().int().min(1).max(30).default(8),

  // Idle / Wait-Time Auto-Release
  idleAutoReleaseEnabled: z.boolean().default(true),
  idleWaitMinutes: z.number().int().min(15).max(360).default(120),
  idleMinOrders: z.number().int().min(1).max(10).default(2),
  singleOrderMaxHoldEnabled: z.boolean().default(true),
  singleOrderMaxHoldMinutes: z.number().int().min(15).max(240).default(90),

  // SLA & Safety
  slaUrgencyOverrideEnabled: z.boolean().default(true),
  slaUrgencyBufferMin: z.number().int().min(5).max(60).default(15),
  highValueSoloLockEnabled: z.boolean().default(false),
  highValueSoloThreshold: z.number().min(500).max(100000).default(10000),
  maxPickupRadiusKm: z.number().min(0.5).max(25).default(5),

  // Routing & Cargo
  zoneCorridorEnabled: z.boolean().default(true),
  corridorMaxAngleDeg: z.number().int().min(15).max(180).default(60),
  multiStoreConsolidationEnabled: z.boolean().default(true),
  fragileGuardEnabled: z.boolean().default(true),
  tryAndBuyCapEnabled: z.boolean().default(true),
  maxTryAndBuyPerBatch: z.number().int().min(0).max(6).default(2),
  reverseReturnBundlingEnabled: z.boolean().default(true),
  codCapEnabled: z.boolean().default(true),
  codCashInHandCap: z.number().min(500).max(50000).default(5000),

  // Security & OTP
  pickupOtpRequired: z.boolean().default(true),
  deliveryOtpRequired: z.boolean().default(true),
  otpMaxAttempts: z.number().int().min(2).max(10).default(5),
  otpTtlMinutes: z.number().int().min(15).max(480).default(180),
  otpLockoutMinutes: z.number().int().min(5).max(120).default(30),
  pickupPhotoRequired: z.boolean().default(false),
  deliveryPhotoRequired: z.boolean().default(false),

  // Per-vehicle default overrides
  vehicleOverrides: z
    .object({
      EV_BIKE: VehicleOverrideSchema,
      SCOOTER: VehicleOverrideSchema,
      CARGO_BIKE: VehicleOverrideSchema,
      VAN: VehicleOverrideSchema,
    })
    .default({
      EV_BIKE: { maxWeightKg: 10, maxOrders: 4, maxBags: 6 },
      SCOOTER: { maxWeightKg: 12, maxOrders: 4, maxBags: 7 },
      CARGO_BIKE: { maxWeightKg: 25, maxOrders: 6, maxBags: 14 },
      VAN: { maxWeightKg: 80, maxOrders: 12, maxBags: 30 },
    }),
});

export type DispatchRules = z.infer<typeof DispatchRulesSchema>;

export const DEFAULT_DISPATCH_RULES: DispatchRules = DispatchRulesSchema.parse({});

export type PresetName = "Normal" | "Peak Rush" | "Rain / Weather" | "Low-Volume Night";

export const RULE_PRESETS: Record<
  PresetName,
  { description: string; badge: string; rules: Partial<DispatchRules> }
> = {
  Normal: {
    description: "Balanced batching: 10 kg cap, 3–4 orders, 2h idle release, nearby interleave on.",
    badge: "Default",
    rules: {
      ...DEFAULT_DISPATCH_RULES,
    },
  },
  "Peak Rush": {
    description: "High throughput: tighter 60m idle release, 5-order batches, wider corridor (85°).",
    badge: "High Demand",
    rules: {
      maxWeightKg: 12,
      dispatchFillPercent: 85,
      minOrdersToDispatch: 3,
      maxOrdersPerBatch: 5,
      idleWaitMinutes: 60,
      idleMinOrders: 2,
      singleOrderMaxHoldMinutes: 45,
      slaUrgencyBufferMin: 12,
      corridorMaxAngleDeg: 85,
      nearbyDeliveryRadiusKm: 2.0,
      maxDetourMinutes: 6,
      maxPickupRadiusKm: 6,
      multiStoreConsolidationEnabled: true,
    },
  },
  "Rain / Weather": {
    description: "Safety-first: lower weight (8 kg), max 2 orders, shorter pickup radius, photo proof ON.",
    badge: "Caution",
    rules: {
      maxWeightKg: 8,
      dispatchFillPercent: 80,
      minOrdersToDispatch: 2,
      maxOrdersPerBatch: 2,
      idleWaitMinutes: 45,
      idleMinOrders: 1,
      singleOrderMaxHoldMinutes: 35,
      slaUrgencyBufferMin: 25,
      maxPickupRadiusKm: 3.5,
      nearbyDeliveryRadiusKm: 1.2,
      maxDetourMinutes: 5,
      pickupPhotoRequired: true,
      fragileGuardEnabled: true,
    },
  },
  "Low-Volume Night": {
    description: "Avoid stranded parcels: 1–2 orders release, 180m wait cap with single-order guard at 60m.",
    badge: "Night Ops",
    rules: {
      maxWeightKg: 10,
      minOrdersToDispatch: 1,
      maxOrdersPerBatch: 3,
      idleWaitMinutes: 180,
      idleMinOrders: 2,
      singleOrderMaxHoldEnabled: true,
      singleOrderMaxHoldMinutes: 60,
      slaUrgencyBufferMin: 20,
      highValueSoloLockEnabled: true,
      highValueSoloThreshold: 5000,
      maxPickupRadiusKm: 7,
      corridorMaxAngleDeg: 110,
    },
  },
};

export interface DispatchRuleConfigRecord {
  id: string;
  scope: RuleScope;
  scopeKey?: string | null;
  presetName: string;
  version: number;
  isActive: boolean;
  rules: DispatchRules;
  updatedByUserId: string;
  updatedByName: string;
  updatedAt: string;
  createdAt: string;
}

export function resolveEffectiveRules(
  globalRules: DispatchRules,
  vehicleType?: VehicleType,
  riderOverrides?: { maxWeightKgOverride?: number | null; maxOrdersOverride?: number | null },
  scopedOverrides?: Array<{ scope: RuleScope; scopeKey?: string | null; rules: Partial<DispatchRules> }>,
  context?: { zoneId?: string; storeId?: string }
): DispatchRules {
  let merged: DispatchRules = { ...globalRules };

  if (vehicleType && globalRules.vehicleOverrides?.[vehicleType]) {
    const v = globalRules.vehicleOverrides[vehicleType];
    merged = {
      ...merged,
      maxWeightKg: v.maxWeightKg,
      maxOrdersPerBatch: v.maxOrders,
      maxBagsPerRider: v.maxBags,
    };
  }

  if (scopedOverrides) {
    for (const ov of scopedOverrides) {
      if (ov.scope === "ZONE" && context?.zoneId && ov.scopeKey === context.zoneId) {
        merged = { ...merged, ...ov.rules };
      }
    }
    for (const ov of scopedOverrides) {
      if (ov.scope === "VEHICLE" && vehicleType && ov.scopeKey === vehicleType) {
        merged = { ...merged, ...ov.rules };
      }
    }
    for (const ov of scopedOverrides) {
      if (ov.scope === "STORE" && context?.storeId && ov.scopeKey === context.storeId) {
        merged = { ...merged, ...ov.rules };
      }
    }
  }

  if (riderOverrides?.maxWeightKgOverride) {
    merged.maxWeightKg = riderOverrides.maxWeightKgOverride;
  }
  if (riderOverrides?.maxOrdersOverride) {
    merged.maxOrdersPerBatch = riderOverrides.maxOrdersOverride;
  }

  return merged;
}

export function diffRules(
  before: DispatchRules,
  after: DispatchRules
): Record<string, { before: unknown; after: unknown }> {
  const diff: Record<string, { before: unknown; after: unknown }> = {};
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]) as Set<keyof DispatchRules>;
  for (const key of keys) {
    const bVal = before[key];
    const aVal = after[key];
    if (JSON.stringify(bVal) !== JSON.stringify(aVal)) {
      diff[key] = { before: bVal, after: aVal };
    }
  }
  return diff;
}
