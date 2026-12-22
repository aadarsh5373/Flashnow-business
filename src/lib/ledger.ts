import { calculateTcsGst, roundMoney } from "./gst";
import { getDb } from "./dataStore";
import { generateId } from "./security";
import type {
  LedgerEntryRecord,
  LedgerEntryType,
  StoreOrderRecord,
} from "./types";

export const DEFAULT_COMMISSION_RATE_PERCENT = 15;
export const DEFAULT_COMMISSION_GST_PERCENT = 18;
export const DEFAULT_TCS_GST_PERCENT = 0.5;
export const DEFAULT_TDS_INCOME_TAX_PERCENT = 0.1;

export interface RecordLedgerInput {
  idempotencyKey: string;
  storeId: string;
  storeOrderId?: string | null;
  orderItemId?: string | null;
  entryType: LedgerEntryType;
  direction: "CREDIT" | "DEBIT";
  amount: number;
  referenceId?: string | null;
  note?: string | null;
  createdAt?: string;
}

/**
 * Append-only, idempotent marketplace ledger writer.
 * Calling this twice with the same `idempotencyKey` returns the existing entry
 * without inserting a duplicate row.
 */
export function recordLedgerEntry(input: RecordLedgerInput): {
  entry: LedgerEntryRecord;
  duplicate: boolean;
} {
  const db = getDb();
  const existing = db.ledger.find((e) => e.idempotencyKey === input.idempotencyKey);
  if (existing) {
    return { entry: existing, duplicate: true };
  }

  const entry: LedgerEntryRecord = {
    id: generateId("led"),
    idempotencyKey: input.idempotencyKey,
    storeId: input.storeId,
    storeOrderId: input.storeOrderId ?? null,
    orderItemId: input.orderItemId ?? null,
    entryType: input.entryType,
    direction: input.direction,
    amount: roundMoney(Math.max(0, input.amount)),
    currency: "INR",
    referenceId: input.referenceId ?? null,
    note: input.note ?? null,
    createdAt: input.createdAt ?? new Date().toISOString(),
  };

  db.ledger.unshift(entry);
  return { entry, duplicate: false };
}

/**
 * Records item-level sale ledger entries (plus FlashNow discount & platform fees)
 * safely with deterministic idempotency keys.
 */
export function recordOrderSaleLedger(
  order: StoreOrderRecord,
  options?: {
    commissionRatePercent?: number;
    commissionGstPercent?: number;
    tcsRatePercent?: number;
    tdsRatePercent?: number;
    isIntraState?: boolean;
  }
): { recordedCount: number; duplicateCount: number } {
  const commissionRate = options?.commissionRatePercent ?? DEFAULT_COMMISSION_RATE_PERCENT;
  const commissionGstRate = options?.commissionGstPercent ?? DEFAULT_COMMISSION_GST_PERCENT;
  const tcsRate = options?.tcsRatePercent ?? DEFAULT_TCS_GST_PERCENT;
  const tdsRate = options?.tdsRatePercent ?? DEFAULT_TDS_INCOME_TAX_PERCENT;

  let recordedCount = 0;
  let duplicateCount = 0;

  const track = (res: { duplicate: boolean }) => {
    if (res.duplicate) duplicateCount += 1;
    else recordedCount += 1;
  };

  const storeDiscount = order.storeDiscount ?? order.discount ?? 0;
  const flashnowDiscount = order.flashnowDiscount ?? 0;
  let keptGross = 0;

  for (const item of order.items) {
    const keptQty = Math.max(0, item.quantity - item.returnedQty);
    const grossLine = roundMoney(item.quantity * item.unitPrice);
    keptGross += roundMoney(keptQty * item.unitPrice);

    track(
      recordLedgerEntry({
        idempotencyKey: `sale:${order.id}:${item.orderItemId}`,
        storeId: order.storeId,
        storeOrderId: order.id,
        orderItemId: item.orderItemId,
        entryType: "SALE",
        direction: "CREDIT",
        amount: grossLine,
        referenceId: order.orderNumber,
        note: `Sale of ${item.quantity}x ${item.sku} (${item.productName})`,
      })
    );

    if (item.returnedQty > 0) {
      track(
        recordLedgerEntry({
          idempotencyKey: `return:${order.id}:${item.orderItemId}:${item.returnedQty}`,
          storeId: order.storeId,
          storeOrderId: order.id,
          orderItemId: item.orderItemId,
          entryType: "RETURN",
          direction: "DEBIT",
          amount: roundMoney(item.returnedQty * item.unitPrice),
          referenceId: order.orderNumber,
          note: `Return of ${item.returnedQty}x ${item.sku}`,
        })
      );
    }
  }

  if (storeDiscount > 0) {
    track(
      recordLedgerEntry({
        idempotencyKey: `store_disc:${order.id}`,
        storeId: order.storeId,
        storeOrderId: order.id,
        entryType: "STORE_DISCOUNT",
        direction: "DEBIT",
        amount: storeDiscount,
        referenceId: order.orderNumber,
        note: "Store-funded discount (reduces store invoice taxable value)",
      })
    );
  }

  if (flashnowDiscount > 0) {
    // Recorded as CREDIT note metadata: FlashNow bears this marketing cost so store still gets full net value.
    track(
      recordLedgerEntry({
        idempotencyKey: `fn_disc:${order.id}`,
        storeId: order.storeId,
        storeOrderId: order.id,
        entryType: "FLASHNOW_DISCOUNT",
        direction: "CREDIT",
        amount: flashnowDiscount,
        referenceId: order.orderNumber,
        note: "FlashNow-funded promo discount (platform marketing spend; store GST base unchanged)",
      })
    );
  }

  const netSupplyGross = Math.max(0, roundMoney(keptGross - storeDiscount));
  if (netSupplyGross > 0) {
    const commission = roundMoney((netSupplyGross * commissionRate) / 100);
    const commissionGst = roundMoney((commission * commissionGstRate) / 100);
    const tcs = calculateTcsGst(netSupplyGross, tcsRate, options?.isIntraState ?? true);
    const tds = roundMoney((netSupplyGross * tdsRate) / 100);

    track(
      recordLedgerEntry({
        idempotencyKey: `comm:${order.id}`,
        storeId: order.storeId,
        storeOrderId: order.id,
        entryType: "COMMISSION",
        direction: "DEBIT",
        amount: commission,
        referenceId: order.orderNumber,
        note: `Platform commission (${commissionRate}%)`,
      })
    );
    track(
      recordLedgerEntry({
        idempotencyKey: `comm_gst:${order.id}`,
        storeId: order.storeId,
        storeOrderId: order.id,
        entryType: "COMMISSION_GST",
        direction: "DEBIT",
        amount: commissionGst,
        referenceId: order.orderNumber,
        note: `GST on platform commission (${commissionGstRate}%)`,
      })
    );
    track(
      recordLedgerEntry({
        idempotencyKey: `tcs:${order.id}`,
        storeId: order.storeId,
        storeOrderId: order.id,
        entryType: "TCS_GST",
        direction: "DEBIT",
        amount: tcs.total,
        referenceId: order.orderNumber,
        note: `Section 52 ECO TCS (${tcsRate}%)`,
      })
    );
    track(
      recordLedgerEntry({
        idempotencyKey: `tds:${order.id}`,
        storeId: order.storeId,
        storeOrderId: order.id,
        entryType: "TDS_INCOME_TAX",
        direction: "DEBIT",
        amount: tds,
        referenceId: order.orderNumber,
        note: `Section 194-O TDS (${tdsRate}%)`,
      })
    );
  }

  return { recordedCount, duplicateCount };
}

export interface Gstr8StoreRow {
  storeId: string;
  storeName: string;
  gstin: string;
  stateCode: string;
  grossTaxableSupplies: number;
  returnedTaxableSupplies: number;
  netTaxableSupplies: number;
  tcsRatePercent: number;
  tcsCgst: number;
  tcsSgst: number;
  tcsIgst: number;
  tcsTotal: number;
  storeDiscount: number;
  flashnowDiscount: number;
  commission: number;
  commissionGst: number;
  tdsIncomeTax: number;
  estimatedNetStorePayable: number;
  invoiceCount: number;
  creditNoteCount: number;
}

export interface CompanyReconciliationSummary {
  generatedAt: string;
  tcsRatePercent: number;
  totals: {
    grossSalesInclusive: number;
    returnsInclusive: number;
    netSalesInclusive: number;
    storeDiscountTotal: number;
    flashnowDiscountBurn: number;
    platformCommissionRevenue: number;
    platformCommissionGstOutput: number;
    platformDeliveryFeeRevenue: number;
    netPlatformContribution: number;
    totalTcsPayable: number;
    totalTdsPayable: number;
    totalStorePayable: number;
  };
  duplicateHealth: {
    duplicateOrderPairs: number;
    duplicateInvoiceNumbers: number;
    ledgerEntriesCount: number;
    status: "HEALTHY" | "WARNING";
  };
  gstr8Rows: Gstr8StoreRow[];
}

/**
 * Pure reconciliation & GSTR-8 ECO TCS computation across all approved stores
 * based on issued TAX_INVOICE & CREDIT_NOTE documents + orders.
 */
export function buildReconciliationSummary(
  commissionRatePercent = DEFAULT_COMMISSION_RATE_PERCENT,
  tcsRatePercent = DEFAULT_TCS_GST_PERCENT,
  tdsRatePercent = DEFAULT_TDS_INCOME_TAX_PERCENT
): CompanyReconciliationSummary {
  const db = getDb();

  // Duplicate checks
  const orderPairSet = new Set<string>();
  let duplicateOrderPairs = 0;
  for (const o of db.orders) {
    const k = `${o.orderId}::${o.storeId}`;
    if (orderPairSet.has(k)) duplicateOrderPairs += 1;
    else orderPairSet.add(k);
  }

  const invSet = new Set<string>();
  let duplicateInvoiceNumbers = 0;
  for (const inv of db.invoices) {
    if (invSet.has(inv.invoiceNumber)) duplicateInvoiceNumbers += 1;
    else invSet.add(inv.invoiceNumber);
  }

  let totalGrossSales = 0;
  let totalReturns = 0;
  let totalStoreDiscount = 0;
  let totalFlashnowDiscount = 0;
  let totalCommission = 0;
  let totalCommissionGst = 0;
  let totalDeliveryFees = 0;
  let totalTcs = 0;
  let totalTds = 0;
  let totalStorePayable = 0;

  const gstr8Rows: Gstr8StoreRow[] = [];

  for (const store of db.stores) {
    const storeInvoices = db.invoices.filter((i) => i.storeId === store.id);
    const taxInvs = storeInvoices.filter((i) => i.type === "TAX_INVOICE");
    const creditNotes = storeInvoices.filter((i) => i.type === "CREDIT_NOTE");
    const storeOrders = db.orders.filter(
      (o) =>
        o.storeId === store.id &&
        !["REJECTED_BY_STORE", "NEW"].includes(o.status)
    );

    const grossTaxable = roundMoney(
      taxInvs.reduce((s, i) => s + i.taxableValue, 0)
    );
    const retTaxable = roundMoney(
      creditNotes.reduce((s, i) => s + i.taxableValue, 0)
    );
    const netTaxable = Math.max(0, roundMoney(grossTaxable - retTaxable));

    // Compute intra vs inter-state TCS from order-level net taxable
    let tcsCgst = 0;
    let tcsSgst = 0;
    let tcsIgst = 0;
    for (const inv of taxInvs) {
      const isIntra = inv.igst === 0;
      const bd = calculateTcsGst(inv.taxableValue, tcsRatePercent, isIntra);
      tcsCgst += bd.cgst;
      tcsSgst += bd.sgst;
      tcsIgst += bd.igst;
    }
    for (const cn of creditNotes) {
      const isIntra = cn.igst === 0;
      const bd = calculateTcsGst(cn.taxableValue, tcsRatePercent, isIntra);
      tcsCgst = Math.max(0, roundMoney(tcsCgst - bd.cgst));
      tcsSgst = Math.max(0, roundMoney(tcsSgst - bd.sgst));
      tcsIgst = Math.max(0, roundMoney(tcsIgst - bd.igst));
    }
    const tcsTotal = roundMoney(tcsCgst + tcsSgst + tcsIgst);

    const grossIncl = roundMoney(
      storeOrders.reduce((s, o) => s + o.subtotal, 0)
    );
    const retIncl = roundMoney(
      storeOrders.reduce(
        (s, o) =>
          s + o.items.reduce((is, it) => is + it.returnedQty * it.unitPrice, 0),
        0
      )
    );
    const storeDisc = roundMoney(
      storeOrders.reduce((s, o) => s + (o.storeDiscount ?? o.discount ?? 0), 0)
    );
    const fnDisc = roundMoney(
      storeOrders.reduce((s, o) => s + (o.flashnowDiscount ?? 0), 0)
    );
    const delFees = roundMoney(
      storeOrders.reduce((s, o) => s + o.deliveryFee, 0)
    );

    const netSalesIncl = Math.max(0, roundMoney(grossIncl - retIncl - storeDisc));
    const commission = roundMoney((netSalesIncl * commissionRatePercent) / 100);
    const commissionGst = roundMoney((commission * DEFAULT_COMMISSION_GST_PERCENT) / 100);
    const tds = roundMoney((netSalesIncl * tdsRatePercent) / 100);
    const netPayable = Math.max(
      0,
      roundMoney(netSalesIncl - commission - commissionGst - tcsTotal - tds)
    );

    if (storeOrders.length === 0 && storeInvoices.length === 0) continue;

    totalGrossSales += grossIncl;
    totalReturns += retIncl;
    totalStoreDiscount += storeDisc;
    totalFlashnowDiscount += fnDisc;
    totalCommission += commission;
    totalCommissionGst += commissionGst;
    totalDeliveryFees += delFees;
    totalTcs += tcsTotal;
    totalTds += tds;
    totalStorePayable += netPayable;

    gstr8Rows.push({
      storeId: store.id,
      storeName: store.storeName,
      gstin: store.gstNumber,
      stateCode: store.stateCode,
      grossTaxableSupplies: grossTaxable,
      returnedTaxableSupplies: retTaxable,
      netTaxableSupplies: netTaxable,
      tcsRatePercent,
      tcsCgst: roundMoney(tcsCgst),
      tcsSgst: roundMoney(tcsSgst),
      tcsIgst: roundMoney(tcsIgst),
      tcsTotal,
      storeDiscount: storeDisc,
      flashnowDiscount: fnDisc,
      commission,
      commissionGst,
      tdsIncomeTax: tds,
      estimatedNetStorePayable: netPayable,
      invoiceCount: taxInvs.length,
      creditNoteCount: creditNotes.length,
    });
  }

  return {
    generatedAt: new Date().toISOString(),
    tcsRatePercent,
    totals: {
      grossSalesInclusive: roundMoney(totalGrossSales),
      returnsInclusive: roundMoney(totalReturns),
      netSalesInclusive: Math.max(0, roundMoney(totalGrossSales - totalReturns - totalStoreDiscount)),
      storeDiscountTotal: roundMoney(totalStoreDiscount),
      flashnowDiscountBurn: roundMoney(totalFlashnowDiscount),
      platformCommissionRevenue: roundMoney(totalCommission),
      platformCommissionGstOutput: roundMoney(totalCommissionGst),
      platformDeliveryFeeRevenue: roundMoney(totalDeliveryFees),
      netPlatformContribution: roundMoney(
        totalCommission + totalDeliveryFees - totalFlashnowDiscount
      ),
      totalTcsPayable: roundMoney(totalTcs),
      totalTdsPayable: roundMoney(totalTds),
      totalStorePayable: roundMoney(totalStorePayable),
    },
    duplicateHealth: {
      duplicateOrderPairs,
      duplicateInvoiceNumbers,
      ledgerEntriesCount: db.ledger.length,
      status:
        duplicateOrderPairs === 0 && duplicateInvoiceNumbers === 0
          ? "HEALTHY"
          : "WARNING",
    },
    gstr8Rows,
  };
}
