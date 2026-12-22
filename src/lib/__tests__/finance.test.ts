import { beforeEach, describe, expect, it } from "vitest";
import { resetDbToSeed, getDb } from "../dataStore";
import { generateTaxInvoiceForOrder } from "../dispatchService";
import {
  calculateItemizedGstBreakdown,
  calculateTcsGst,
  formatInvoiceNumber,
  roundMoney,
} from "../gst";
import {
  buildReconciliationSummary,
  recordLedgerEntry,
  recordOrderSaleLedger,
} from "../ledger";

describe("Finance, GST, Idempotent Ledger & Partial Returns", () => {
  beforeEach(() => {
    resetDbToSeed();
  });

  it("calculates itemized GST across mixed HSN rates (5% and 12%) with paise precision", () => {
    const bd = calculateItemizedGstBreakdown(
      [
        { quantity: 1, unitPrice: 840, gstRate: 5 },   // taxable 800, tax 40
        { quantity: 1, unitPrice: 1120, gstRate: 12 }, // taxable 1000, tax 120
      ],
      0,
      "29",
      "29"
    );
    expect(bd.taxableValue).toBe(1800);
    expect(bd.taxTotal).toBe(160);
    expect(bd.cgst).toBe(80);
    expect(bd.sgst).toBe(80);
    expect(bd.igst).toBe(0);
  });

  it("reduces store GST base ONLY on storeDiscount (never flashnowDiscount)", () => {
    const withoutDiscount = calculateItemizedGstBreakdown(
      [{ quantity: 1, unitPrice: 1120, gstRate: 12 }],
      0,
      "29",
      "29"
    );
    const withStoreDiscount = calculateItemizedGstBreakdown(
      [{ quantity: 1, unitPrice: 1120, gstRate: 12 }],
      112,
      "29",
      "29"
    );
    expect(withStoreDiscount.taxableValue).toBe(900);
    expect(withStoreDiscount.taxTotal).toBe(108);
    expect(withoutDiscount.taxableValue).toBe(1000);
  });

  it("computes Section 52 TCS accurately for intra-state and inter-state", () => {
    const intra = calculateTcsGst(10000, 0.5, true);
    expect(intra.total).toBe(50);
    expect(intra.cgst).toBe(25);
    expect(intra.sgst).toBe(25);
    expect(intra.igst).toBe(0);

    const inter = calculateTcsGst(10000, 0.5, false);
    expect(inter.total).toBe(50);
    expect(inter.igst).toBe(50);
    expect(inter.cgst).toBe(0);
  });

  it("formats separate per-store and platform invoice series", () => {
    const fixedDate = new Date("2026-12-22T00:00:00Z");
    expect(formatInvoiceNumber(1, "TAX_INVOICE", "kala-01", fixedDate)).toBe("INV/KALA01/26-27/000001");
    expect(formatInvoiceNumber(3, "CREDIT_NOTE", "KALA01", fixedDate)).toBe("CN/KALA01/26-27/000003");
    expect(formatInvoiceNumber(7, "COMMISSION_INVOICE", "FN", fixedDate)).toBe("COM/FN/26-27/000007");
  });

  it("prevents duplicate ledger entries via idempotency keys", () => {
    const first = recordLedgerEntry({
      idempotencyKey: "sale:ord_x:oi_1",
      storeId: "str_kala",
      entryType: "SALE",
      direction: "CREDIT",
      amount: 1000,
    });
    const second = recordLedgerEntry({
      idempotencyKey: "sale:ord_x:oi_1",
      storeId: "str_kala",
      entryType: "SALE",
      direction: "CREDIT",
      amount: 1000,
    });
    expect(first.duplicate).toBe(false);
    expect(second.duplicate).toBe(true);
    expect(second.entry.id).toBe(first.entry.id);
  });

  it("issues partial credit notes strictly for returnedQty and keeps flashnowDiscount separate", () => {
    const db = getDb();
    const order = db.orders[0];
    expect(order).toBeTruthy();

    // Configure order with 2 items, only 1 returned, plus a FlashNow-funded discount
    order.flashnowDiscount = 200;
    order.storeDiscount = 0;
    order.discount = 0;
    if (order.items.length >= 2) {
      order.items[0].returnedQty = 1;
      order.items[1].returnedQty = 0;
    } else {
      order.items[0].quantity = 2;
      order.items[0].returnedQty = 1;
    }
    const expectedReturnGross = roundMoney(order.items[0].unitPrice * 1);

    const inv = generateTaxInvoiceForOrder(order, "TAX_INVOICE");
    expect(inv.issuer).toBe("STORE");
    const cn = generateTaxInvoiceForOrder(order, "CREDIT_NOTE");
    expect(cn.total).toBe(expectedReturnGross);
    expect(cn.flashnowDiscount).toBe(0);

    // Calling ledger writer twice must report duplicates cleanly
    const res = recordOrderSaleLedger(order);
    expect(res.recordedCount).toBe(0);
    expect(res.duplicateCount).toBeGreaterThan(0);

    const recon = buildReconciliationSummary();
    expect(recon.duplicateHealth.duplicateOrderPairs).toBe(0);
    expect(recon.duplicateHealth.duplicateInvoiceNumbers).toBe(0);
    expect(recon.duplicateHealth.status).toBe("HEALTHY");
  });
});
