"use client";

import React, { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui";
import { downloadCsv, formatInr } from "@/lib/utils";

interface SoldItem {
  sku: string;
  productName: string;
  size: string;
  color: string;
  hsnCode: string;
  unitsSold: number;
  returnsCount: number;
  grossSales: number;
  netRevenue: number;
  currentStock: number;
}

export default function ItemsSoldPage() {
  const [items, setItems] = useState<SoldItem[]>([]);

  useEffect(() => {
    fetch("/api/store/items-sold")
      .then((r) => r.json())
      .then((d) => setItems(d.items ?? []))
      .catch(() => null);
  }, []);

  function exportCsv() {
    downloadCsv(
      "flashnow-items-sold.csv",
      ["SKU", "Product", "Size", "Color", "HSN", "Units Sold", "Returns", "Gross Sales", "Net Revenue", "Stock"],
      items.map((i) => [
        i.sku,
        i.productName,
        i.size,
        i.color,
        i.hsnCode,
        i.unitsSold,
        i.returnsCount,
        i.grossSales,
        i.netRevenue,
        i.currentStock,
      ])
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Items Sold Ledger</h1>
          <p className="text-xs text-[var(--fn-muted)] mt-0.5">
            SKU-level unit volume, returns, net revenue, and live floor stock indicator.
          </p>
        </div>
        <Button variant="secondary" size="sm" className="whitespace-nowrap shrink-0" onClick={exportCsv}>
          <Download className="h-3.5 w-3.5 shrink-0" /> Export CSV
        </Button>
      </div>

      <Card className="p-0 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[var(--fn-border)] bg-[var(--fn-elevated)]/60 text-[var(--fn-muted)] uppercase tracking-wider text-[11px]">
            <tr>
              <th className="py-3 px-4">Product</th>
              <th className="py-3 px-4">SKU</th>
              <th className="py-3 px-4">Size / Color</th>
              <th className="py-3 px-4 text-right">Sold</th>
              <th className="py-3 px-4 text-right">Returns</th>
              <th className="py-3 px-4 text-right">Gross</th>
              <th className="py-3 px-4 text-right">Net Revenue</th>
              <th className="py-3 px-4 text-center">Stock</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--fn-border)]">
            {items.map((i) => (
              <tr key={i.sku} className="hover:bg-[var(--fn-elevated)]/40">
                <td className="py-3 px-4 font-semibold text-[var(--fn-ink)]">{i.productName}</td>
                <td className="py-3 px-4 text-[var(--fn-muted)] font-mono">{i.sku}</td>
                <td className="py-3 px-4 text-[var(--fn-muted)]">
                  {i.size} · {i.color}
                </td>
                <td className="py-3 px-4 text-right font-semibold">{i.unitsSold}</td>
                <td className="py-3 px-4 text-right text-amber-700">{i.returnsCount}</td>
                <td className="py-3 px-4 text-right">{formatInr(i.grossSales)}</td>
                <td className="py-3 px-4 text-right font-bold">{formatInr(i.netRevenue)}</td>
                <td className="py-3 px-4 text-center">
                  <Badge variant={i.currentStock <= 5 ? "warn" : "success"}>{i.currentStock}</Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
