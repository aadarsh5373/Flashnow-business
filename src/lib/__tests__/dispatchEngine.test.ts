import { describe, expect, it } from "vitest";
import { evaluateRiderDispatch, type HeldOrderInput, type RiderDispatchInput } from "../dispatchEngine";
import { DEFAULT_DISPATCH_RULES, type DispatchRules } from "../rules";
import { calculateGstBreakdown, isValidGstinFormat, isValidIfsc } from "../gst";
import { hashOtp, signWebhookPayload, verifyOtpHash, verifyWebhookSignature } from "../security";
import { serializeRiderStop } from "../dispatchService";

const BASE = { lat: 12.9716, lng: 77.6412 };

function makeHeld(overrides: Partial<HeldOrderInput> = {}): HeldOrderInput {
  return {
    storeOrderId: "ord_1",
    orderNumber: "FN-1001",
    storeId: "str_1",
    weightKg: 3.0,
    bagCount: 1,
    orderValue: 3000,
    isCod: false,
    codAmount: 0,
    isFragile: false,
    tryAndBuy: false,
    minutesToPromisedEta: 60,
    customerLocation: { lat: 12.995, lng: 77.6412 }, // ~2.6 km north
    ...overrides,
  };
}

function makeInput(overrides: Partial<RiderDispatchInput> = {}): RiderDispatchInput {
  return {
    riderId: "rdr_1",
    zoneId: "BLR-CENTRAL",
    currentLocation: BASE,
    cashInHand: 0,
    minutesSinceLastOrder: 25,
    heldOrders: [],
    candidatePickup: null,
    hasNearbyCandidateWithinWindow: false,
    ...overrides,
  };
}

describe("FlashNow Dynamic Dispatch Engine", () => {
  it("holds 6 kg / 10 kg batch and waits for remaining 4 kg or more orders", () => {
    const decision = evaluateRiderDispatch(
      makeInput({
        heldOrders: [
          makeHeld({ storeOrderId: "1", orderNumber: "FN-1", weightKg: 3.2 }),
          makeHeld({ storeOrderId: "2", orderNumber: "FN-2", weightKg: 2.8 }),
        ],
        minutesSinceLastOrder: 30,
      }),
      DEFAULT_DISPATCH_RULES
    );

    expect(decision.action).toBe("WAIT_FOR_MORE");
    expect(decision.reasonCode).toBe("UNDER_CAPACITY_HOLD");
    expect(decision.metrics.heldWeightKg).toBe(6);
    expect(decision.metrics.remainingWeightKg).toBe(4);
  });

  it("releases batch when max order count (4 orders) is reached", () => {
    const decision = evaluateRiderDispatch(
      makeInput({
        heldOrders: [
          makeHeld({ storeOrderId: "1", orderNumber: "FN-1", weightKg: 1.5 }),
          makeHeld({ storeOrderId: "2", orderNumber: "FN-2", weightKg: 1.5 }),
          makeHeld({ storeOrderId: "3", orderNumber: "FN-3", weightKg: 1.5 }),
          makeHeld({ storeOrderId: "4", orderNumber: "FN-4", weightKg: 1.5 }),
        ],
      }),
      DEFAULT_DISPATCH_RULES
    );

    expect(decision.action).toBe("GO_FOR_DELIVERY");
    expect(decision.reasonCode).toBe("MAX_ORDERS_REACHED");
  });

  it("releases batch when weight reaches 90% fill threshold (9/10 kg)", () => {
    const decision = evaluateRiderDispatch(
      makeInput({
        heldOrders: [
          makeHeld({ storeOrderId: "1", orderNumber: "FN-1", weightKg: 4.5 }),
          makeHeld({ storeOrderId: "2", orderNumber: "FN-2", weightKg: 4.6 }),
        ],
      }),
      DEFAULT_DISPATCH_RULES
    );

    expect(decision.action).toBe("GO_FOR_DELIVERY");
    expect(decision.reasonCode).toBe("WEIGHT_CAPACITY_REACHED");
  });

  it("auto-releases 2 held orders after 125m idle (limit 120m / 2 hrs)", () => {
    const decision = evaluateRiderDispatch(
      makeInput({
        heldOrders: [
          makeHeld({ storeOrderId: "1", orderNumber: "FN-1", weightKg: 2.0 }),
          makeHeld({ storeOrderId: "2", orderNumber: "FN-2", weightKg: 2.0 }),
        ],
        minutesSinceLastOrder: 125,
      }),
      DEFAULT_DISPATCH_RULES
    );

    expect(decision.action).toBe("GO_FOR_DELIVERY");
    expect(decision.reasonCode).toBe("IDLE_TIMEOUT_RELEASE");
    expect(decision.explanation).toContain("125m");
  });

  it("does NOT idle-release when idleAutoReleaseEnabled is toggled OFF", () => {
    const rules: DispatchRules = {
      ...DEFAULT_DISPATCH_RULES,
      idleAutoReleaseEnabled: false,
    };
    const decision = evaluateRiderDispatch(
      makeInput({
        heldOrders: [
          makeHeld({ storeOrderId: "1", orderNumber: "FN-1", weightKg: 2.0 }),
          makeHeld({ storeOrderId: "2", orderNumber: "FN-2", weightKg: 2.0 }),
        ],
        minutesSinceLastOrder: 200,
      }),
      rules
    );

    expect(decision.action).toBe("WAIT_FOR_MORE");
  });

  it("interleaves a nearby delivery (0.7 km away) before going to next pickup", () => {
    const decision = evaluateRiderDispatch(
      makeInput({
        heldOrders: [
          makeHeld({
            storeOrderId: "1",
            orderNumber: "FN-NEAR",
            weightKg: 2.0,
            customerLocation: { lat: 12.9779, lng: 77.6412 }, // ~0.7 km north
          }),
        ],
        candidatePickup: {
          storeOrderId: "2",
          orderNumber: "FN-PICK",
          storeId: "str_1",
          zoneId: "BLR-CENTRAL",
          jobType: "DELIVERY",
          weightKg: 2.0,
          bagCount: 1,
          orderValue: 3000,
          isCod: false,
          codAmount: 0,
          isFragile: false,
          tryAndBuy: false,
          storeLocation: { lat: 12.9896, lng: 77.6412 }, // ~2.0 km north
          customerLocation: { lat: 13.005, lng: 77.6412 },
        },
      }),
      DEFAULT_DISPATCH_RULES
    );

    expect(decision.action).toBe("DELIVER_NEARBY");
    expect(decision.reasonCode).toBe("NEARBY_DELIVERY_INTERLEAVE");
    expect(decision.recommendedStopOrder[0]).toBe("FN-NEAR");
  });

  it("triggers SLA urgency override before weight or idle rules", () => {
    const decision = evaluateRiderDispatch(
      makeInput({
        heldOrders: [
          makeHeld({
            storeOrderId: "1",
            orderNumber: "FN-URGENT",
            weightKg: 1.5,
            minutesToPromisedEta: 10,
          }),
        ],
      }),
      DEFAULT_DISPATCH_RULES
    );

    expect(decision.action).toBe("GO_FOR_DELIVERY");
    expect(decision.reasonCode).toBe("SLA_URGENCY_OVERRIDE");
  });

  it("pauses assignment when autoDispatchEnabled kill switch is OFF", () => {
    const decision = evaluateRiderDispatch(
      makeInput({ heldOrders: [makeHeld()] }),
      { ...DEFAULT_DISPATCH_RULES, autoDispatchEnabled: false }
    );
    expect(decision.action).toBe("OPS_OVERRIDE");
    expect(decision.reasonCode).toBe("AUTO_DISPATCH_PAUSED");
  });
});

describe("Security, Progressive Location Gate & GST helpers", () => {
  it("verifies OTP hashes with timing-safe equality and rejects wrong OTP", () => {
    const hash = hashOtp("482910", "job_test");
    expect(verifyOtpHash("482910", "job_test", hash)).toBe(true);
    expect(verifyOtpHash("000000", "job_test", hash)).toBe(false);
    expect(verifyOtpHash("482910", "other_job", hash)).toBe(false);
  });

  it("verifies HMAC webhook signatures accurately", () => {
    const payload = JSON.stringify({ orderId: "main_1", total: 2400 });
    const sig = signWebhookPayload(payload);
    expect(verifyWebhookSignature(payload, sig)).toBe(true);
    expect(verifyWebhookSignature(payload, `sha256=${sig}`)).toBe(true);
    expect(verifyWebhookSignature(payload, "deadbeef")).toBe(false);
  });

  it("strictly strips customer PII from RiderStopDTO before Pickup OTP is verified", () => {
    const lockedStop = serializeRiderStop("job_assigned_1048");
    expect(lockedStop).not.toBeNull();
    expect(lockedStop!.customerLocationUnlocked).toBe(false);
    expect(lockedStop!.customer).toBeNull();
    expect(lockedStop!.store.name).toContain("Kala Studios");

    const unlockedStop = serializeRiderStop("job_hold_1041");
    expect(unlockedStop).not.toBeNull();
    expect(unlockedStop!.customerLocationUnlocked).toBe(true);
    expect(unlockedStop!.customer).not.toBeNull();
    expect(unlockedStop!.customer!.address.length).toBeGreaterThan(5);
  });

  it("validates GSTIN & IFSC formats and splits intra-state vs inter-state GST", () => {
    expect(isValidGstinFormat("29AABCK1234F1Z5")).toBe(true);
    expect(isValidGstinFormat("INVALIDGST")).toBe(false);
    expect(isValidIfsc("HDFC0001245")).toBe(true);
    expect(isValidIfsc("BADIFSC")).toBe(false);

    const intra = calculateGstBreakdown(1120, 12, "29", "29");
    expect(intra.taxableValue).toBe(1000);
    expect(intra.cgst).toBe(60);
    expect(intra.sgst).toBe(60);
    expect(intra.igst).toBe(0);

    const inter = calculateGstBreakdown(1120, 12, "29", "36");
    expect(inter.cgst).toBe(0);
    expect(inter.sgst).toBe(0);
    expect(inter.igst).toBe(120);
  });
});
