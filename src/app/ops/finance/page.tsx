"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Download, RefreshCw, ShieldCheck } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui";
import { downloadCsv, formatInr } from "@/lib/utils";
import type { CompanyReconciliationSummary } from "@/lib/ledger";

export default function OpsFinancePage() {
  const [data, setData] = useState<CompanyReconciliationSummary | null>(null);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch("/api/ops/reconciliation");
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  function exportGstr8() {
    if (!data) return;
    downloadCsv(
      "flashnow-gstr8-tcs-summary.csv",
      [
        "Store",
        "GSTIN",
        "State Code",
        "Gross Taxable",
        "Returns Taxable",
        "Net Taxable Supplies",
        "TCS Rate %",
        "TCS CGST",
        "TCS SGST",
        "TCS IGST",
        "TCS Total",
        "Store Discount",
        "FlashNow Discount Burn",
        "Commission",
        "Commission GST (18%)",
        "TDS (194-O)",
        "Est. Net Store Payable",
      ],
      data.gstr8Rows.map((r) => [
        r.storeName,
        r.gstin,
        r.stateCode,
        r.grossTaxableSupplies,
        r.returnedTaxableSupplies,
        r.netTaxableSupplies,
        r.tcsRatePercent,
        r.tcsCgst,
        r.tcsSgst,
        r.tcsIgst,
        r.tcsTotal,
        r.storeDiscount,
        r.flashnowDiscount,
        r.commission,
        r.commissionGst,
        r.tdsIncomeTax,
        r.estimatedNetStorePayable,
      ])
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Finance, Reconciliation & GSTR-8</h1>
          <p className="text-xs text-[var(--fn-muted)] mt-0.5">
            Platform P&L snapshot, FlashNow-funded discount burn, Section 52 TCS summary, and duplicate/ledger health.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </Button>
          <Button variant="primary" size="sm" onClick={exportGstr8} disabled={!data}>
            <Download className="h-3.5 w-3.5" /> Export GSTR-8 CSV
          </Button>
        </div>
      </div>

      {data && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Card className="p-4">
              <div className="text-[11px] uppercase text-[var(--fn-muted)] font-semibold">Net GMV (Incl. GST)</div>
              <div className="text-xl font-bold mt-1">{formatInr(data.totals.netSalesInclusive, 2)}</div>
              <div className="text-[11px] text-[var(--fn-muted)] mt-1">
                Returns: −{formatInr(data.totals.returnsInclusive, 2)}
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-[11px] uppercase text-[var(--fn-muted)] font-semibold">Commission + Delivery</div>
              <div className="text-xl font-bold mt-1">
                {formatInr(data.totals.platformCommissionRevenue + data.totals.platformDeliveryFeeRevenue, 2)}
              </div>
              <div className="text-[11px] text-[var(--fn-muted)] mt-1">
                Out GST (18%): {formatInr(data.totals.platformCommissionGstOutput, 2)}
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-[11px] uppercase text-[var(--fn-muted)] font-semibold">FlashNow Discount Burn</div>
              <div className="text-xl font-bold mt-1 text-rose-600">
                −{formatInr(data.totals.flashnowDiscountBurn, 2)}
              </div>
              <div className="text-[11px] text-[var(--fn-muted)] mt-1">
                Net Contribution: {formatInr(data.totals.netPlatformContribution, 2)}
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-[11px] uppercase text-[var(--fn-muted)] font-semibold">TCS (GSTR-8) + TDS</div>
              <div className="text-xl font-bold mt-1">
                {formatInr(data.totals.totalTcsPayable + data.totals.totalTdsPayable, 2)}
              </div>
              <div className="text-[11px] text-[var(--fn-muted)] mt-1">
                TCS {data.tcsRatePercent}%: {formatInr(data.totals.totalTcsPayable, 2)} · TDS: {formatInr(data.totals.totalTdsPayable, 2)}
              </div>
            </Card>
          </div>

          <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              {data.duplicateHealth.status === "HEALTHY" ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              ) : (
                <AlertTriangle className="h-5 w-5 text-amber-600" />
              )}
              <div>
                <div className="text-sm font-bold flex items-center gap-2">
                  Duplicate & Ledger Integrity Check
                  <Badge variant={data.duplicateHealth.status === "HEALTHY" ? "success" : "warn"}>
                    {data.duplicateHealth.status}
                  </Badge>
                </div>
                <div className="text-xs text-[var(--fn-muted)]">
                  Duplicate (orderId, storeId) pairs: <strong>{data.duplicateHealth.duplicateOrderPairs}</strong> ·
                  Duplicate invoice numbers: <strong>{data.duplicateHealth.duplicateInvoiceNumbers}</strong> ·
                  Idempotent ledger rows: <strong>{data.duplicateHealth.ledgerEntriesCount}</strong>
                </div>
              </div>
            </div>
            <div className="text-xs text-[var(--fn-muted)] flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4" /> Store GST base excludes FlashNow-funded discounts
            </div>
          </Card>

          <Card className="p-0 overflow-x-auto">
            <div className="px-4 py-3 border-b border-[var(--fn-border)] text-sm font-bold">
              GSTR-8 ECO TCS Reconciliation by Partner Store
            </div>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--fn-border)] bg-[var(--fn-elevated)]/60 text-[var(--fn-muted)] uppercase text-[11px]">
                <tr>
                  <th className="py-3 px-4">Store / GSTIN</th>
                  <th className="py-3 px-4 text-right">Net Taxable</th>
                  <th className="py-3 px-4 text-right">TCS ({data.tcsRatePercent}%)</th>
                  <th className="py-3 px-4 text-right">Store Disc.</th>
                  <th className="py-3 px-4 text-right">FlashNow Disc.</th>
                  <th className="py-3 px-4 text-right">Comm. + GST</th>
                  <th className="py-3 px-4 text-right">TDS</th>
                  <th className="py-3 px-4 text-right">Est. Payout</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--fn-border)]">
                {data.gstr8Rows.map((row) => (
                  <tr key={row.storeId} className="hover:bg-[var(--fn-elevated)]/40">
                    <td className="py-3 px-4">
                      <div className="font-semibold">{row.storeName}</div>
                      <div className="font-mono text-[10px] text-[var(--fn-muted)]">
                        {row.gstin} · {row.invoiceCount} INV / {row.creditNoteCount} CN
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-medium">{formatInr(row.netTaxableSupplies, 2)}</td>
                    <td className="py-3 px-4 text-right">{formatInr(row.tcsTotal, 2)}</td>
                    <td className="py-3 px-4 text-right">{formatInr(row.storeDiscount, 2)}</td>
                    <td className="py-3 px-4 text-right text-rose-600">{formatInr(row.flashnowDiscount, 2)}</td>
                    <td className="py-3 px-4 text-right">
                      {formatInr(row.commission + row.commissionGst, 2)}
                    </td>
                    <td className="py-3 px-4 text-right">{formatInr(row.tdsIncomeTax, 2)}</td>
                    <td className="py-3 px-4 text-right font-bold">{formatInr(row.estimatedNetStorePayable, 2)}</td>
                  </tr>
                ))}
                {data.gstr8Rows.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-6 text-center text-[var(--fn-muted)]">
                      No invoiced store sales yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </Card>
        </>
      )}
    </div>
  );
}
