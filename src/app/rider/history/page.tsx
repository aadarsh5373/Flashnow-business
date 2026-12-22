"use client";

import React, { useEffect, useState } from "react";
import { IndianRupee, Wallet } from "lucide-react";
import { Card } from "@/components/ui";
import { formatDateTime, formatInr } from "@/lib/utils";

export default function RiderHistoryPage() {
  const [data, setData] = useState<{
    totalEarnings: number;
    cashInHand: number;
    completedCount: number;
    history: Array<{
      jobId: string;
      orderNumber: string;
      storeName: string;
      weightKg: number;
      payoutAmount: number;
      codAmount: number;
      completedAt: string;
    }>;
  } | null>(null);

  useEffect(() => {
    fetch("/api/rider/history")
      .then((r) => r.json())
      .then(setData)
      .catch(() => null);
  }, []);

  if (!data) return <div className="text-xs text-[var(--fn-muted)]">Loading earnings...</div>;

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-bold">Earnings & Completed Trips</h1>

      <div className="grid grid-cols-2 gap-3">
        <Card className="p-4 bg-[#F01E44]/10 border-[#F01E44]/35">
          <div className="text-[11px] font-semibold flex items-center gap-1">
            <IndianRupee className="h-3.5 w-3.5" /> Total Earnings
          </div>
          <div className="text-xl font-bold mt-1">{formatInr(data.totalEarnings)}</div>
        </Card>
        <Card className="p-4">
          <div className="text-[11px] font-semibold flex items-center gap-1 text-[var(--fn-muted)]">
            <Wallet className="h-3.5 w-3.5" /> COD Cash in Hand
          </div>
          <div className="text-xl font-bold mt-1">{formatInr(data.cashInHand)}</div>
        </Card>
      </div>

      <Card className="p-4 space-y-2">
        <div className="text-xs font-bold text-[var(--fn-muted)]">
          Trip Log ({data.completedCount} completed this session)
        </div>
        {data.history.length === 0 ? (
          <div className="text-xs text-[var(--fn-muted)] py-4 text-center">
            Complete a delivery on the Active Shift tab to see it logged here.
          </div>
        ) : (
          <div className="divide-y divide-[var(--fn-border)]">
            {data.history.map((h) => (
              <div key={h.jobId} className="py-2.5 flex items-center justify-between text-xs">
                <div>
                  <div className="font-bold">#{h.orderNumber}</div>
                  <div className="text-[var(--fn-muted)]">
                    {h.storeName} · {h.weightKg} kg · {formatDateTime(h.completedAt)}
                  </div>
                </div>
                <div className="text-right font-bold">
                  +₹{h.payoutAmount}
                  {h.codAmount > 0 && (
                    <div className="text-[10px] text-[var(--fn-muted)]">COD {formatInr(h.codAmount)}</div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
