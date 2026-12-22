export const GST_STATE_CODES: Record<string, string> = {
  "01": "Jammu & Kashmir",
  "02": "Himachal Pradesh",
  "03": "Punjab",
  "04": "Chandigarh",
  "05": "Uttarakhand",
  "06": "Haryana",
  "07": "Delhi",
  "08": "Rajasthan",
  "09": "Uttar Pradesh",
  "10": "Bihar",
  "19": "West Bengal",
  "24": "Gujarat",
  "27": "Maharashtra",
  "29": "Karnataka",
  "32": "Kerala",
  "33": "Tamil Nadu",
  "36": "Telangana",
};

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;

export function isValidGstinFormat(gstin: string): boolean {
  return GSTIN_REGEX.test(gstin.trim().toUpperCase());
}

export function isValidIfsc(ifsc: string): boolean {
  return IFSC_REGEX.test(ifsc.trim().toUpperCase());
}

export function isValidPan(pan: string): boolean {
  return PAN_REGEX.test(pan.trim().toUpperCase());
}

export function deriveStateFromGstin(gstin: string): { stateCode: string; stateName: string } {
  const code = gstin.trim().toUpperCase().slice(0, 2);
  return {
    stateCode: code,
    stateName: GST_STATE_CODES[code] ?? "Karnataka",
  };
}

export function maskBankAccount(accountNumber: string): string {
  const clean = accountNumber.replace(/\s+/g, "");
  if (clean.length <= 4) return clean;
  return `${"•".repeat(Math.max(4, clean.length - 4))}${clean.slice(-4)}`;
}

/** Integer-paise rounding to avoid floating-point drift on GST / ledger totals. */
export function toPaise(amount: number): number {
  return Math.round(amount * 100);
}

export function fromPaise(paise: number): number {
  return Math.round(paise) / 100;
}

export function roundMoney(amount: number): number {
  return fromPaise(toPaise(amount));
}

export interface GstBreakdown {
  taxableValue: number;
  cgst: number;
  sgst: number;
  igst: number;
  taxTotal: number;
}

export interface LineItemGstInput {
  quantity: number;
  unitPrice: number;
  gstRate: number;
}

/**
 * Calculates GST strictly in integer paise.
 * Supports CGST+SGST (intra-state) vs IGST (inter-state).
 */
export function calculateGstBreakdown(
  grossAmountInclusive: number,
  gstRatePercent: number,
  storeStateCode: string,
  placeOfSupplyStateCode: string
): GstBreakdown {
  const grossPaise = Math.max(0, toPaise(grossAmountInclusive));
  const divisor = 1 + gstRatePercent / 100;
  const taxablePaise = Math.round(grossPaise / divisor);
  const taxTotalPaise = grossPaise - taxablePaise;
  const isIntraState = storeStateCode === placeOfSupplyStateCode;

  if (isIntraState) {
    const halfPaise = Math.floor(taxTotalPaise / 2);
    return {
      taxableValue: fromPaise(taxablePaise),
      cgst: fromPaise(halfPaise),
      sgst: fromPaise(taxTotalPaise - halfPaise),
      igst: 0,
      taxTotal: fromPaise(taxTotalPaise),
    };
  }

  return {
    taxableValue: fromPaise(taxablePaise),
    cgst: 0,
    sgst: 0,
    igst: fromPaise(taxTotalPaise),
    taxTotal: fromPaise(taxTotalPaise),
  };
}

/**
 * Calculates itemized GST across mixed apparel HSN rates (e.g. 5% and 12%).
 * IMPORTANT: Only `storeDiscount` reduces the store's taxable value.
 * Platform-funded (`flashnowDiscount`) NEVER reduces the store's GST taxable base
 * per CGST Act Section 15(2)(e) & 15(3).
 */
export function calculateItemizedGstBreakdown(
  items: LineItemGstInput[],
  storeDiscount: number,
  storeStateCode: string,
  placeOfSupplyStateCode: string
): GstBreakdown {
  const grossLines = items.map((it) => Math.max(0, toPaise(it.quantity * it.unitPrice)));
  const totalGrossPaise = grossLines.reduce((s, p) => s + p, 0);
  const discountPaise = Math.min(totalGrossPaise, Math.max(0, toPaise(storeDiscount)));

  if (totalGrossPaise === 0) {
    return { taxableValue: 0, cgst: 0, sgst: 0, igst: 0, taxTotal: 0 };
  }

  let taxableSum = 0;
  let cgstSum = 0;
  let sgstSum = 0;
  let igstSum = 0;
  let taxSum = 0;
  let allocatedDiscount = 0;

  for (let idx = 0; idx < items.length; idx++) {
    const lineGross = grossLines[idx];
    const isLast = idx === items.length - 1;
    const lineDiscount = isLast
      ? discountPaise - allocatedDiscount
      : Math.round((discountPaise * lineGross) / totalGrossPaise);
    allocatedDiscount += lineDiscount;

    const netLineGrossPaise = Math.max(0, lineGross - lineDiscount);
    const bd = calculateGstBreakdown(
      fromPaise(netLineGrossPaise),
      items[idx].gstRate,
      storeStateCode,
      placeOfSupplyStateCode
    );
    taxableSum += toPaise(bd.taxableValue);
    cgstSum += toPaise(bd.cgst);
    sgstSum += toPaise(bd.sgst);
    igstSum += toPaise(bd.igst);
    taxSum += toPaise(bd.taxTotal);
  }

  return {
    taxableValue: fromPaise(taxableSum),
    cgst: fromPaise(cgstSum),
    sgst: fromPaise(sgstSum),
    igst: fromPaise(igstSum),
    taxTotal: fromPaise(taxSum),
  };
}

/**
 * Computes Section 52 CGST E-Commerce Operator TCS (currently 0.5% net:
 * 0.25% CGST + 0.25% SGST intra-state, or 0.5% IGST inter-state).
 */
export function calculateTcsGst(
  netTaxableSupplyValue: number,
  ratePercent = 0.5,
  isIntraState = true
): { ratePercent: number; cgst: number; sgst: number; igst: number; total: number } {
  const basePaise = Math.max(0, toPaise(netTaxableSupplyValue));
  const totalPaise = Math.round((basePaise * ratePercent) / 100);
  if (isIntraState) {
    const half = Math.floor(totalPaise / 2);
    return {
      ratePercent,
      cgst: fromPaise(half),
      sgst: fromPaise(totalPaise - half),
      igst: 0,
      total: fromPaise(totalPaise),
    };
  }
  return {
    ratePercent,
    cgst: 0,
    sgst: 0,
    igst: fromPaise(totalPaise),
    total: fromPaise(totalPaise),
  };
}

export function getCurrentFinancialYear(date = new Date()): string {
  const year = date.getMonth() >= 3 ? date.getFullYear() : date.getFullYear() - 1;
  return `${String(year).slice(-2)}-${String((year + 1) % 100).padStart(2, "0")}`;
}

export function formatInvoiceNumber(
  sequence: number,
  type: "TAX_INVOICE" | "CREDIT_NOTE" | "COMMISSION_INVOICE" | "DELIVERY_INVOICE" = "TAX_INVOICE",
  seriesCode = "FN",
  date = new Date()
): string {
  const prefixMap = {
    TAX_INVOICE: "INV",
    CREDIT_NOTE: "CN",
    COMMISSION_INVOICE: "COM",
    DELIVERY_INVOICE: "DLV",
  };
  const cleanSeries = seriesCode.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 6) || "FN";
  const fy = getCurrentFinancialYear(date);
  return `${prefixMap[type]}/${cleanSeries}/${fy}/${String(sequence).padStart(6, "0")}`;
}
