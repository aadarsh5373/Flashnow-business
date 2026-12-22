import {
  evaluateRiderDispatch,
  checkCandidatePickupEligibility,
  type CandidatePickupInput,
  type DispatchDecision,
  type HeldOrderInput,
} from "./dispatchEngine";
import { haversineKm } from "./geo";
import {
  calculateItemizedGstBreakdown,
  formatInvoiceNumber,
  roundMoney,
} from "./gst";
import { recordOrderSaleLedger } from "./ledger";
import { resolveEffectiveRules } from "./rules";
import { getActiveGlobalRules, getDb, saveDb } from "./dataStore";
import { generateId } from "./security";
import { maskPhoneNumber, minutesBetween } from "./utils";
import type {
  InvoiceRecord,
  RiderProfileRecord,
  RiderStopDTO,
  StoreOrderRecord,
  StoreOrderViewDTO,
} from "./types";

export function buildRiderDispatchInput(
  rider: RiderProfileRecord,
  candidateOrder?: StoreOrderRecord | null,
  candidateJobType: "DELIVERY" | "REVERSE_PICKUP" = "DELIVERY"
) {
  const db = getDb();
  const activeJobs = db.dispatchJobs.filter(
    (j) =>
      j.riderId === rider.id &&
      (j.state === "PICKED_UP" || j.state === "DELIVERING")
  );

  const heldOrders: HeldOrderInput[] = activeJobs
    .map((job) => {
      const order = db.orders.find((o) => o.id === job.storeOrderId);
      if (!order) return null;
      const etaDiff = (new Date(order.promisedEtaAt).getTime() - Date.now()) / 60_000;
      return {
        storeOrderId: order.id,
        orderNumber: order.orderNumber,
        storeId: order.storeId,
        weightKg: order.totalWeightKg,
        bagCount: order.bagCount,
        orderValue: order.total,
        isCod: order.isCod,
        codAmount: order.codAmount,
        isFragile: order.isFragile,
        tryAndBuy: order.tryAndBuy,
        minutesToPromisedEta: Math.round(etaDiff),
        customerLocation: { lat: order.customerLat, lng: order.customerLng },
      };
    })
    .filter((o): o is HeldOrderInput => Boolean(o));

  const batch = rider.currentBatchId
    ? db.batches.find((b) => b.id === rider.currentBatchId)
    : undefined;

  const minutesSinceLastOrder = batch
    ? minutesBetween(batch.lastOrderAssignedAt)
    : heldOrders.length > 0
      ? Math.min(
          ...activeJobs.map((j) => minutesBetween(j.pickupVerifiedAt || j.createdAt))
        )
      : 0;

  let candidatePickup: CandidatePickupInput | null = null;
  if (candidateOrder) {
    const store = db.stores.find((s) => s.id === candidateOrder.storeId);
    if (store) {
      candidatePickup = {
        storeOrderId: candidateOrder.id,
        orderNumber: candidateOrder.orderNumber,
        storeId: candidateOrder.storeId,
        zoneId: store.zoneId,
        jobType: candidateJobType,
        weightKg: candidateOrder.totalWeightKg,
        bagCount: candidateOrder.bagCount,
        orderValue: candidateOrder.total,
        isCod: candidateOrder.isCod,
        codAmount: candidateOrder.codAmount,
        isFragile: candidateOrder.isFragile,
        tryAndBuy: candidateOrder.tryAndBuy,
        storeLocation: { lat: store.latitude, lng: store.longitude },
        customerLocation: {
          lat: candidateOrder.customerLat,
          lng: candidateOrder.customerLng,
        },
      };
    }
  }

  return {
    input: {
      riderId: rider.id,
      zoneId: rider.zoneId,
      currentLocation: { lat: rider.currentLat, lng: rider.currentLng },
      cashInHand: rider.cashInHand,
      minutesSinceLastOrder,
      heldOrders,
      candidatePickup,
      hasNearbyCandidateWithinWindow: Boolean(candidatePickup),
    },
    batch,
    activeJobs,
  };
}

export async function evaluateRiderCurrentState(
  riderId: string
): Promise<{ decision: DispatchDecision; effectiveRules: Awaited<ReturnType<typeof getActiveGlobalRules>> } | null> {
  const db = getDb();
  const rider = db.riders.find((r) => r.id === riderId);
  if (!rider) return null;

  const globalRules = await getActiveGlobalRules();
  const scopedConfigs = db.ruleConfigs
    .filter((c) => c.scope !== "GLOBAL" && c.isActive)
    .map((c) => ({ scope: c.scope, scopeKey: c.scopeKey, rules: c.rules }));

  const effectiveRules = resolveEffectiveRules(
    globalRules,
    rider.vehicleType,
    {
      maxWeightKgOverride: rider.maxWeightKgOverride,
      maxOrdersOverride: rider.maxOrdersOverride,
    },
    scopedConfigs,
    { zoneId: rider.zoneId }
  );

  // Pick nearest queued job as potential candidate
  const queuedJobs = db.dispatchJobs.filter((j) => j.state === "QUEUED" && !j.riderId);
  let bestCandidateOrder: StoreOrderRecord | null = null;
  let bestDist = Infinity;

  for (const job of queuedJobs) {
    const order = db.orders.find((o) => o.id === job.storeOrderId);
    if (!order) continue;
    const store = db.stores.find((s) => s.id === order.storeId);
    if (!store) continue;
    const d = haversineKm(
      { lat: rider.currentLat, lng: rider.currentLng },
      { lat: store.latitude, lng: store.longitude }
    );
    if (d < bestDist) {
      bestDist = d;
      bestCandidateOrder = order;
    }
  }

  const { input } = buildRiderDispatchInput(rider, bestCandidateOrder);
  const decision = evaluateRiderDispatch(input, effectiveRules);
  return { decision, effectiveRules };
}

export async function tryAutoAssignQueuedJob(jobId: string): Promise<{
  assigned: boolean;
  riderId?: string;
  riderName?: string;
  reason: string;
}> {
  const db = getDb();
  const job = db.dispatchJobs.find((j) => j.id === jobId);
  if (!job || job.state !== "QUEUED") {
    return { assigned: false, reason: "Job not queued" };
  }
  const order = db.orders.find((o) => o.id === job.storeOrderId);
  if (!order) return { assigned: false, reason: "Order not found" };

  const globalRules = await getActiveGlobalRules();
  if (!globalRules.autoDispatchEnabled) {
    return { assigned: false, reason: "Auto-dispatch kill switch is ON" };
  }

  const onlineRiders = db.riders.filter((r) => r.isOnline && !r.isOnBreak);
  let bestRider: { rider: RiderProfileRecord; dist: number; decision: DispatchDecision } | null = null;

  for (const rider of onlineRiders) {
    const rules = resolveEffectiveRules(
      globalRules,
      rider.vehicleType,
      {
        maxWeightKgOverride: rider.maxWeightKgOverride,
        maxOrdersOverride: rider.maxOrdersOverride,
      },
      undefined,
      { zoneId: rider.zoneId, storeId: order.storeId }
    );
    const { input } = buildRiderDispatchInput(rider, order, job.jobType);
    if (!input.candidatePickup) continue;
    const check = checkCandidatePickupEligibility(input, input.candidatePickup, rules);
    if (!check.eligible) continue;

    const decision = evaluateRiderDispatch(input, rules);
    if (decision.action !== "ASSIGN_PICKUP") continue;

    const dist = check.distanceToStoreKm ?? 99;
    if (!bestRider || dist < bestRider.dist) {
      bestRider = { rider, dist, decision };
    }
  }

  if (!bestRider) {
    return { assigned: false, reason: "No eligible rider available under active dispatch rules" };
  }

  const { rider, dist, decision } = bestRider;
  const now = new Date().toISOString();

  // Ensure rider has an active collecting batch
  let batchId = rider.currentBatchId;
  let batch = batchId ? db.batches.find((b) => b.id === batchId && b.status === "COLLECTING") : undefined;
  if (!batch) {
    batchId = generateId("bat");
    batch = {
      id: batchId,
      riderId: rider.id,
      status: "COLLECTING",
      totalWeightKg: 0,
      orderCount: 0,
      bagCount: 0,
      lastOrderAssignedAt: now,
      createdAt: now,
    };
    db.batches.push(batch);
    rider.currentBatchId = batchId;
  }

  job.riderId = rider.id;
  job.batchId = batch.id;
  job.state = "ASSIGNED";
  job.distanceToStoreKm = dist;
  job.customerLocationUnlocked = false;
  job.updatedAt = now;

  order.status = "RIDER_ASSIGNED";
  order.updatedAt = now;

  batch.lastOrderAssignedAt = now;

  db.decisionLogs.unshift({
    id: generateId("dec"),
    riderId: rider.id,
    riderName: rider.name,
    batchId: batch.id,
    storeOrderId: order.id,
    orderNumber: order.orderNumber,
    action: decision.action,
    reasonCode: decision.reasonCode,
    explanation: decision.explanation,
    snapshotJson: decision.metrics,
    createdAt: now,
  });

  saveDb(db);
  return {
    assigned: true,
    riderId: rider.id,
    riderName: rider.name,
    reason: decision.explanation,
  };
}

export function recalcBatchCounters(riderId: string): void {
  const db = getDb();
  const rider = db.riders.find((r) => r.id === riderId);
  if (!rider || !rider.currentBatchId) return;
  const batch = db.batches.find((b) => b.id === rider.currentBatchId);
  if (!batch) return;

  const heldJobs = db.dispatchJobs.filter(
    (j) =>
      j.batchId === batch.id &&
      (j.state === "PICKED_UP" || j.state === "DELIVERING")
  );
  let totalWeight = 0;
  let totalBags = 0;
  for (const job of heldJobs) {
    const order = db.orders.find((o) => o.id === job.storeOrderId);
    if (order) {
      totalWeight += order.totalWeightKg;
      totalBags += order.bagCount;
    }
  }
  batch.totalWeightKg = Number(totalWeight.toFixed(2));
  batch.orderCount = heldJobs.length;
  batch.bagCount = totalBags;

  // Complete batch if all jobs are finished
  const remaining = db.dispatchJobs.filter(
    (j) => j.batchId === batch.id && j.state !== "COMPLETED" && j.state !== "CANCELLED"
  );
  if (remaining.length === 0) {
    batch.status = "COMPLETED";
    batch.completedAt = new Date().toISOString();
    rider.currentBatchId = null;
  }
}

export function generateTaxInvoiceForOrder(
  order: StoreOrderRecord,
  type: "TAX_INVOICE" | "CREDIT_NOTE" = "TAX_INVOICE"
): InvoiceRecord {
  const db = getDb();
  const store = db.stores.find((s) => s.id === order.storeId);
  const storeStateCode = store?.stateCode ?? "29";
  const storeState = store?.state ?? "Karnataka";
  const seriesCode = store?.storeCode ?? "FN";
  const placeOfSupplyStateCode = order.customerStateCode || storeStateCode;
  const isIntraState = storeStateCode === placeOfSupplyStateCode;

  const storeDiscount = roundMoney(order.storeDiscount ?? order.discount ?? 0);
  const flashnowDiscount = roundMoney(order.flashnowDiscount ?? 0);

  if (type === "TAX_INVOICE") {
    const existing = db.invoices.find(
      (inv) => inv.storeOrderId === order.id && inv.type === "TAX_INVOICE"
    );
    if (existing) return existing;
  }

  // For CREDIT_NOTE, only include items that actually have returnedQty > 0.
  const invoiceItems =
    type === "CREDIT_NOTE"
      ? order.items
          .filter((it) => it.returnedQty > 0)
          .map((it) => ({
            productName: it.productName,
            sku: it.sku,
            hsnCode: it.hsnCode,
            quantity: it.returnedQty,
            unitPrice: it.unitPrice,
            gstRate: it.gstRate,
            lineTotal: roundMoney(it.returnedQty * it.unitPrice),
          }))
      : order.items.map((it) => ({
          productName: it.productName,
          sku: it.sku,
          hsnCode: it.hsnCode,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
          gstRate: it.gstRate,
          lineTotal: roundMoney(it.quantity * it.unitPrice),
        }));

  // Fallback for legacy orders where return was triggered without item-level qty
  const effectiveItems =
    invoiceItems.length > 0
      ? invoiceItems
      : order.items.map((it) => ({
          productName: it.productName,
          sku: it.sku,
          hsnCode: it.hsnCode,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
          gstRate: it.gstRate,
          lineTotal: roundMoney(it.quantity * it.unitPrice),
        }));

  const grossForDoc = roundMoney(
    effectiveItems.reduce((sum, it) => sum + it.lineTotal, 0)
  );
  // Pro-rate storeDiscount across partial credit notes; NEVER deduct flashnowDiscount from store taxable base.
  const appliedStoreDiscount =
    type === "CREDIT_NOTE" && order.subtotal > 0
      ? roundMoney((storeDiscount * grossForDoc) / order.subtotal)
      : storeDiscount;

  const gst = calculateItemizedGstBreakdown(
    effectiveItems.map((it) => ({
      quantity: it.quantity,
      unitPrice: it.unitPrice,
      gstRate: it.gstRate,
    })),
    appliedStoreDiscount,
    storeStateCode,
    placeOfSupplyStateCode
  );

  // Per-store sequential invoice numbering (GST Rule 46 compliance)
  const storeSeqKey = store?.id ?? order.storeId;
  let seq: number;
  if (type === "TAX_INVOICE") {
    db.storeInvoiceSequences = db.storeInvoiceSequences ?? {};
    seq = (db.storeInvoiceSequences[storeSeqKey] ?? 0) + 1;
    db.storeInvoiceSequences[storeSeqKey] = seq;
    db.invoiceSequence = Math.max(db.invoiceSequence + 1, seq + 1);
  } else {
    db.storeCreditNoteSequences = db.storeCreditNoteSequences ?? {};
    seq = (db.storeCreditNoteSequences[storeSeqKey] ?? 0) + 1;
    db.storeCreditNoteSequences[storeSeqKey] = seq;
    db.creditNoteSequence = Math.max(db.creditNoteSequence + 1, seq + 1);
  }

  const parentInvoice =
    type === "CREDIT_NOTE"
      ? db.invoices.find(
          (inv) => inv.storeOrderId === order.id && inv.type === "TAX_INVOICE"
        )
      : undefined;

  const netProductTotal = Math.max(0, roundMoney(grossForDoc - appliedStoreDiscount));
  const total =
    type === "TAX_INVOICE"
      ? roundMoney(netProductTotal + order.deliveryFee)
      : netProductTotal;

  const invoice: InvoiceRecord = {
    id: generateId(type === "TAX_INVOICE" ? "inv" : "cn"),
    storeOrderId: order.id,
    orderNumber: order.orderNumber,
    storeId: order.storeId,
    storeName: store?.storeName ?? "FlashNow Partner Store",
    storeGstin: store?.gstNumber ?? "29AABCF0000A1Z5",
    storeState,
    invoiceNumber: formatInvoiceNumber(seq, type, seriesCode),
    type,
    issuer: "STORE",
    customerName: order.customerName,
    taxableValue: gst.taxableValue,
    cgst: gst.cgst,
    sgst: gst.sgst,
    igst: gst.igst,
    deliveryFee: type === "TAX_INVOICE" ? order.deliveryFee : 0,
    discount: appliedStoreDiscount,
    storeDiscount: appliedStoreDiscount,
    flashnowDiscount: type === "TAX_INVOICE" ? flashnowDiscount : 0,
    total,
    placeOfSupplyState: order.customerState || storeState,
    parentInvoiceId: parentInvoice?.id ?? null,
    issuedAt: new Date().toISOString(),
    items: effectiveItems,
  };

  db.invoices.unshift(invoice);

  // Sync idempotent item-level marketplace ledger entries
  recordOrderSaleLedger(order, { isIntraState });

  return invoice;
}

/**
 * Projects a DispatchJob + StoreOrder into the STRICT RiderStopDTO.
 * Customer name, phone, address, coordinates, and delivery notes are NEVER included
 * unless `job.customerLocationUnlocked === true` (atomically set on valid Pickup OTP).
 */
export function serializeRiderStop(jobId: string): RiderStopDTO | null {
  const db = getDb();
  const job = db.dispatchJobs.find((j) => j.id === jobId);
  if (!job) return null;
  const order = db.orders.find((o) => o.id === job.storeOrderId);
  const store = order ? db.stores.find((s) => s.id === order.storeId) : undefined;
  const rider = job.riderId ? db.riders.find((r) => r.id === job.riderId) : undefined;
  if (!order || !store) return null;

  const isUnlocked = Boolean(job.customerLocationUnlocked && job.pickupVerifiedAt);
  const isLockedOut = Boolean(job.lockedUntil && new Date(job.lockedUntil).getTime() > Date.now());

  const distStore =
    rider
      ? haversineKm({ lat: rider.currentLat, lng: rider.currentLng }, { lat: store.latitude, lng: store.longitude })
      : job.distanceToStoreKm ?? 0;

  const distCust =
    rider
      ? haversineKm({ lat: rider.currentLat, lng: rider.currentLng }, { lat: order.customerLat, lng: order.customerLng })
      : job.distanceToCustomerKm ?? 0;

  return {
    jobId: job.id,
    storeOrderId: order.id,
    orderNumber: order.orderNumber,
    jobType: job.jobType,
    state: job.state,
    orderStatus: order.status,
    sequenceOrder: job.sequenceOrder,
    slotType: order.slotType,
    weightKg: order.totalWeightKg,
    bagCount: order.bagCount,
    itemCount: order.items.reduce((s, i) => s + i.quantity, 0),
    isFragile: order.isFragile,
    tryAndBuy: order.tryAndBuy,
    isCod: order.isCod,
    codAmount: order.codAmount,
    promisedEtaAt: order.promisedEtaAt,
    payoutAmount: job.payoutAmount,
    customerLocationUnlocked: isUnlocked,
    isLockedOut,
    lockedUntil: job.lockedUntil ?? null,
    pickupOtpAttempts: job.pickupOtpAttempts,
    deliveryOtpAttempts: job.deliveryOtpAttempts,
    pickupVerifiedAt: job.pickupVerifiedAt ?? null,
    trialStartedAt: order.trialStartedAt ?? null,
    distanceToStoreKm: distStore,
    store: {
      id: store.id,
      name: store.storeName,
      address: [store.addressLine1, store.addressLine2, store.city, store.pincode]
        .filter(Boolean)
        .join(", "),
      pickupInstructions: store.pickupInstructions,
      contactPhone: store.contactPhone,
      lat: store.latitude,
      lng: store.longitude,
    },
    customer: isUnlocked
      ? {
          name: order.customerName,
          maskedPhone: maskPhoneNumber(order.customerPhone),
          address: [order.customerAddressLine1, order.customerAddressLine2, order.customerCity, order.customerPincode]
            .filter(Boolean)
            .join(", "),
          lat: order.customerLat,
          lng: order.customerLng,
          deliveryNotes: order.deliveryNotes,
          distanceKm: distCust,
        }
      : null,
  };
}

export function serializeStoreOrder(order: StoreOrderRecord): StoreOrderViewDTO {
  const db = getDb();
  const job = db.dispatchJobs.find((j) => j.storeOrderId === order.id);
  const rider = job?.riderId ? db.riders.find((r) => r.id === job.riderId) : undefined;
  const { customerPhone, ...rest } = order;

  return {
    ...rest,
    customerPhoneMasked: maskPhoneNumber(customerPhone),
    dispatchJob: job
      ? {
          id: job.id,
          state: job.state,
          riderId: job.riderId,
          riderName: rider?.name ?? null,
          riderVehicle: rider?.vehicleType ?? null,
          riderPhone: rider?.phone ?? null,
          pickupOtpExpiresAt: job.pickupOtpExpiresAt,
          pickupOtpAttempts: job.pickupOtpAttempts,
          pickupVerifiedAt: job.pickupVerifiedAt,
          deliveryVerifiedAt: job.deliveryVerifiedAt,
          customerLocationUnlocked: job.customerLocationUnlocked,
          lockedUntil: job.lockedUntil,
          // Visible to Store Manager strictly BEFORE pickup verification
          pickupOtpVisible:
            !job.pickupVerifiedAt && job.pickupOtpDisplay ? job.pickupOtpDisplay : null,
        }
      : null,
  };
}
