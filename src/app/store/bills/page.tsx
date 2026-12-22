"use client";

import React, { useEffect, useState } from "react";
import { Download, Printer, Receipt } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui";
import { downloadCsv, formatDateTime, formatInr } from "@/lib/utils";
import type { InvoiceRecord, SettlementPayoutRecord } from "@/lib/types";
import type { Gstr8StoreRow } from "@/lib/ledger";

export default function StoreBillsPage() {
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [settlements, setSettlements] = useState<SettlementPayoutRecord[]>([]);
  const [tcsSummary, setTcsSummary] = useState<Gstr8StoreRow | null>(null);
  const [selected, setSelected] = useState<InvoiceRecord | null>(null);

  useEffect(() => {
    fetch("/api/store/bills")
      .then((r) => r.json())
      .then((d) => {
        setInvoices(d.invoices ?? []);
        setSettlements(d.settlements ?? []);
        setTcsSummary(d.tcsSummary ?? null);
      })
      .catch(() => null);
  }, []);

  function exportCsv() {
    downloadCsv(
      "flashnow-gst-invoices.csv",
      [
        "Invoice #",
        "Type",
        "Order #",
        "Store Discount",
        "FlashNow Discount (Platform-Funded)",
        "Taxable",
        "CGST",
        "SGST",
        "IGST",
        "Total",
        "Place of Supply",
      ],
      invoices.map((i) => [
        i.invoiceNumber,
        i.type,
        i.orderNumber,
        i.storeDiscount ?? i.discount,
        i.flashnowDiscount ?? 0,
        i.taxableValue,
        i.cgst,
        i.sgst,
        i.igst,
        i.total,
        i.placeOfSupplyState,
      ])
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between no-print">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Bills, GST Invoices & Payouts</h1>
          <p className="text-xs text-[var(--fn-muted)] mt-0.5">
            Sequential tax invoices (CGST+SGST intra-state / IGST inter-state), credit notes, and settlement ledger.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={exportCsv}>
          <Download className="h-3.5 w-3.5" /> Export GST CSV
        </Button>
      </div>

      {/* Store GSTR-8 TCS Summary */}
      {tcsSummary && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 no-print">
          <Card className="p-4">
            <div className="text-[11px] uppercase text-[var(--fn-muted)] font-semibold">Net Taxable Supplies</div>
            <div className="text-lg font-bold mt-1">{formatInr(tcsSummary.netTaxableSupplies, 2)}</div>
          </Card>
          <Card className="p-4">
            <div className="text-[11px] uppercase text-[var(--fn-muted)] font-semibold">
              TCS Deducted ({tcsSummary.tcsRatePercent}%)
            </div>
            <div className="text-lg font-bold mt-1">{formatInr(tcsSummary.tcsTotal, 2)}</div>
          </Card>
          <Card className="p-4">
            <div className="text-[11px] uppercase text-[var(--fn-muted)] font-semibold">FlashNow-Funded Disc.</div>
            <div className="text-lg font-bold mt-1">{formatInr(tcsSummary.flashnowDiscount, 2)}</div>
            <div className="text-[10px] text-[var(--fn-muted)]">Does not reduce store GST base</div>
          </Card>
          <Card className="p-4">
            <div className="text-[11px] uppercase text-[var(--fn-muted)] font-semibold">Est. Net Payable</div>
            <div className="text-lg font-bold mt-1">{formatInr(tcsSummary.estimatedNetStorePayable, 2)}</div>
          </Card>
        </div>
      )}

      {/* Invoices Table */}
      <Card className="p-0 overflow-x-auto no-print">
        <div className="px-4 py-3 border-b border-[var(--fn-border)] flex items-center gap-2 text-sm font-bold">
          <Receipt className="h-4 w-4" /> Tax Invoices & Credit Notes
        </div>
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[var(--fn-border)] bg-[var(--fn-elevated)]/60 text-[var(--fn-muted)] uppercase text-[11px]">
            <tr>
              <th className="py-3 px-4">Invoice #</th>
              <th className="py-3 px-4">Type</th>
              <th className="py-3 px-4">Order</th>
              <th className="py-3 px-4">Place of Supply</th>
              <th className="py-3 px-4 text-right">Taxable</th>
              <th className="py-3 px-4 text-right">CGST+SGST / IGST</th>
              <th className="py-3 px-4 text-right">Total</th>
              <th className="py-3 px-4 text-right">PDF</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--fn-border)]">
            {invoices.map((inv) => (
              <tr key={inv.id} className="hover:bg-[var(--fn-elevated)]/40">
                <td className="py-3 px-4 font-mono font-semibold">{inv.invoiceNumber}</td>
                <td className="py-3 px-4">
                  <Badge variant={inv.type === "CREDIT_NOTE" ? "warn" : "success"}>
                    {inv.type === "CREDIT_NOTE" ? "Credit Note" : "Tax Invoice"}
                  </Badge>
                </td>
                <td className="py-3 px-4">#{inv.orderNumber}</td>
                <td className="py-3 px-4">{inv.placeOfSupplyState}</td>
                <td className="py-3 px-4 text-right">{formatInr(inv.taxableValue, 2)}</td>
                <td className="py-3 px-4 text-right">
                  {inv.igst > 0
                    ? `IGST ${formatInr(inv.igst, 2)}`
                    : `${formatInr(inv.cgst, 2)} + ${formatInr(inv.sgst, 2)}`}
                </td>
                <td className="py-3 px-4 text-right font-bold">{formatInr(inv.total, 2)}</td>
                <td className="py-3 px-4 text-right">
                  <Button size="sm" variant="ghost" onClick={() => setSelected(inv)}>
                    <Printer className="h-3.5 w-3.5" /> View
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      {/* Settlement Ledger */}
      <Card className="p-0 overflow-x-auto no-print">
        <div className="px-4 py-3 border-b border-[var(--fn-border)] text-sm font-bold">
          Settlement Payout Ledger
        </div>
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[var(--fn-border)] bg-[var(--fn-elevated)]/60 text-[var(--fn-muted)] uppercase text-[11px]">
            <tr>
              <th className="py-3 px-4">Period</th>
              <th className="py-3 px-4 text-right">Gross Sales</th>
              <th className="py-3 px-4 text-right">Returns</th>
              <th className="py-3 px-4 text-right">Commission</th>
              <th className="py-3 px-4 text-right">TDS</th>
              <th className="py-3 px-4 text-right">Net Payable</th>
              <th className="py-3 px-4">Status / UTR</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--fn-border)]">
            {settlements.map((s) => (
              <tr key={s.id}>
                <td className="py-3 px-4">
                  {formatDateTime(s.periodStart)} – {formatDateTime(s.periodEnd)}
                </td>
                <td className="py-3 px-4 text-right">{formatInr(s.grossSales, 2)}</td>
                <td className="py-3 px-4 text-right text-amber-700">−{formatInr(s.returnsTotal, 2)}</td>
                <td className="py-3 px-4 text-right">−{formatInr(s.commission, 2)}</td>
                <td className="py-3 px-4 text-right">−{formatInr(s.tds, 2)}</td>
                <td className="py-3 px-4 text-right font-bold">{formatInr(s.netPayable, 2)}</td>
                <td className="py-3 px-4">
                  <Badge variant={s.status === "PAID" ? "success" : "warn"}>{s.status}</Badge>
                  {s.utrRef && <div className="text-[10px] text-[var(--fn-muted)] font-mono mt-0.5">{s.utrRef}</div>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      {/* Printable Invoice Preview Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white text-neutral-900 rounded-2xl max-w-2xl w-full p-8 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between border-b pb-4">
              <div>
                <div className="text-xs uppercase font-bold tracking-wider text-neutral-500">
                  {selected.type === "CREDIT_NOTE" ? "GST Credit Note" : "GST Tax Invoice"}
                </div>
                <div className="text-xl font-bold mt-0.5">{selected.invoiceNumber}</div>
                <div className="text-xs text-neutral-600 mt-1">
                  Order #{selected.orderNumber} · Issued {formatDateTime(selected.issuedAt)}
                </div>
              </div>
              <div className="text-right text-xs">
                <div className="font-bold text-sm">{selected.storeName}</div>
                <div>GSTIN: {selected.storeGstin}</div>
                <div>State: {selected.storeState}</div>
              </div>
            </div>

            <div className="text-xs">
              <strong>Billed To:</strong> {selected.customerName} · Place of Supply:{" "}
              <strong>{selected.placeOfSupplyState}</strong>
            </div>

            <table className="w-full text-xs border">
              <thead className="bg-neutral-100">
                <tr>
                  <th className="p-2 text-left">Item / HSN</th>
                  <th className="p-2 text-right">Qty</th>
                  <th className="p-2 text-right">Rate</th>
                  <th className="p-2 text-right">GST %</th>
                  <th className="p-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {selected.items.map((it) => (
                  <tr key={it.sku} className="border-t">
                    <td className="p-2">
                      <div className="font-semibold">{it.productName}</div>
                      <div className="text-neutral-500">HSN {it.hsnCode} · {it.sku}</div>
                    </td>
                    <td className="p-2 text-right">{it.quantity}</td>
                    <td className="p-2 text-right">{formatInr(it.unitPrice, 2)}</td>
                    <td className="p-2 text-right">{it.gstRate}%</td>
                    <td className="p-2 text-right">{formatInr(it.lineTotal, 2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex justify-end">
              <div className="w-64 text-xs space-y-1">
                {selected.discount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Store Discount</span>
                    <span>−{formatInr(selected.storeDiscount ?? selected.discount, 2)}</span>
                  </div>
                )}
                {(selected.flashnowDiscount ?? 0) > 0 && (
                  <div className="flex justify-between text-neutral-500">
                    <span>FlashNow Promo (separate)</span>
                    <span>{formatInr(selected.flashnowDiscount ?? 0, 2)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Taxable Value</span>
                  <span>{formatInr(selected.taxableValue, 2)}</span>
                </div>
                {selected.igst > 0 ? (
                  <div className="flex justify-between">
                    <span>IGST</span>
                    <span>{formatInr(selected.igst, 2)}</span>
                  </div>
                ) : (
                  <>
                    <div className="flex justify-between">
                      <span>CGST</span>
                      <span>{formatInr(selected.cgst, 2)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>SGST</span>
                      <span>{formatInr(selected.sgst, 2)}</span>
                    </div>
                  </>
                )}
                {selected.deliveryFee > 0 && (
                  <div className="flex justify-between">
                    <span>Delivery Fee</span>
                    <span>{formatInr(selected.deliveryFee, 2)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-sm border-t pt-1">
                  <span>Total</span>
                  <span>{formatInr(selected.total, 2)}</span>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 no-print">
              <Button variant="secondary" size="sm" onClick={() => setSelected(null)}>
                Close
              </Button>
              <Button variant="primary" size="sm" onClick={() => window.print()}>
                <Printer className="h-3.5 w-3.5" /> Print / Save PDF
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
