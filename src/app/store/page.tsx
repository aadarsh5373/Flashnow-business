"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowUpRight,
  IndianRupee,
  KeyRound,
  PackageCheck,
  RotateCcw,
  ShoppingBag,
  TrendingUp,
} from "lucide-react";
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge, Card } from "@/components/ui";
import { formatInr } from "@/lib/utils";

interface DashboardData {
  store: {
    storeName: string;
    storeCode: string;
    isOpen: boolean;
    gstNumber: string;
  };
  kpis: {
    dailyRevenue: number;
    weeklyRevenue: number;
    monthlyRevenue: number;
    aov: number;
    totalOrders: number;
    completedOrders: number;
    pendingOrders: number;
    returnRatePercent: number;
    pendingPayout: number;
    newAlerts: number;
    readyOtpCount: number;
  };
  trendData: Array<{ day: string; revenue: number; orders: number }>;
  statusBreakdown: Array<{ name: string; value: number; color: string }>;
}

export default function StoreDashboardPage() {
  const [range, setRange] = useState<"today" | "week" | "month">("month");
  const [data, setData] = useState<DashboardData | null>(null);

  useEffect(() => {
    fetch(`/api/store/dashboard?range=${range}`)
      .then((r) => r.json())
      .then(setData)
      .catch(() => null);
  }, [range]);

  if (!data) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-10 w-64 rounded-xl bg-[var(--fn-elevated)]" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-[var(--fn-elevated)]" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-[var(--fn-ink)]">
              {data.store.storeName}
            </h1>
            <Badge variant={data.store.isOpen ? "success" : "danger"}>
              {data.store.isOpen ? "LIVE" : "PAUSED"}
            </Badge>
          </div>
          <p className="text-xs text-[var(--fn-muted)] mt-1">
            Store Code: {data.store.storeCode} · GSTIN: {data.store.gstNumber}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl border border-[var(--fn-border)] bg-[var(--fn-surface)] p-1">
            {(["today", "week", "month"] as const).map((r) => (
              <button
                key={r}
                onClick={() => setRange(r)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors cursor-pointer ${
                  range === r
                    ? "bg-[#161616] text-white dark:bg-[#F01E44] dark:text-white"
                    : "text-[var(--fn-muted)] hover:text-[var(--fn-ink)]"
                }`}
              >
                {r === "today" ? "Today" : r === "week" ? "7D" : "30D"}
              </button>
            ))}
          </div>
          <Link
            href="/store/orders"
            className="inline-flex items-center justify-center gap-2 h-8 px-3 text-xs rounded-lg font-semibold whitespace-nowrap bg-[#F01E44] text-white hover:bg-[#D4183B] transition-colors"
          >
            Orders Queue
            <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
          </Link>
        </div>
      </div>

      {/* Live Alerts */}
      {(data.kpis.newAlerts > 0 || data.kpis.readyOtpCount > 0) && (
        <div className="grid sm:grid-cols-2 gap-3">
          {data.kpis.newAlerts > 0 && (
            <Link href="/store/orders?tab=new">
              <Card className="p-4 bg-[#F01E44]/10 border-[#F01E44]/35 flex items-center justify-between hover:bg-[#F01E44]/15 transition-colors">
                <div className="flex items-center gap-3">
                  <AlertCircle className="h-5 w-5 text-[#F01E44]" />
                  <div>
                    <div className="text-sm font-bold text-[var(--fn-ink)]">
                      {data.kpis.newAlerts} New Order(s) Waiting Stock Check
                    </div>
                    <div className="text-xs text-[var(--fn-muted)]">
                      Confirm to auto-generate Pickup OTP and dispatch rider
                    </div>
                  </div>
                </div>
                <ArrowUpRight className="h-4 w-4 text-[#F01E44]" />
              </Card>
            </Link>
          )}
          {data.kpis.readyOtpCount > 0 && (
            <Link href="/store/orders?tab=assigned">
              <Card className="p-4 bg-[#161616] text-white flex items-center justify-between hover:bg-[#242424] transition-colors">
                <div className="flex items-center gap-3">
                  <KeyRound className="h-5 w-5 text-[#F01E44]" />
                  <div>
                    <div className="text-sm font-bold">
                      {data.kpis.readyOtpCount} Order(s) with Active Pickup OTP
                    </div>
                    <div className="text-xs text-white/70">
                      Share 6-digit Pickup OTP with rider at dispatch gate
                    </div>
                  </div>
                </div>
                <ArrowUpRight className="h-4 w-4 text-[#F01E44]" />
              </Card>
            </Link>
          )}
        </div>
      )}

      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <div className="flex items-center justify-between text-xs font-medium text-[var(--fn-muted)]">
            <span>Daily Revenue</span>
            <IndianRupee className="h-4 w-4" />
          </div>
          <div className="text-2xl font-bold mt-2">{formatInr(data.kpis.dailyRevenue)}</div>
          <div className="text-[11px] text-[var(--fn-muted)] mt-1">Delivered today</div>
        </Card>
        <Card>
          <div className="flex items-center justify-between text-xs font-medium text-[var(--fn-muted)]">
            <span>Weekly Revenue</span>
            <TrendingUp className="h-4 w-4" />
          </div>
          <div className="text-2xl font-bold mt-2">{formatInr(data.kpis.weeklyRevenue)}</div>
          <div className="text-[11px] text-[var(--fn-muted)] mt-1">Last 7 days</div>
        </Card>
        <Card>
          <div className="flex items-center justify-between text-xs font-medium text-[var(--fn-muted)]">
            <span>Monthly Revenue</span>
            <TrendingUp className="h-4 w-4" />
          </div>
          <div className="text-2xl font-bold mt-2">{formatInr(data.kpis.monthlyRevenue)}</div>
          <div className="text-[11px] text-[var(--fn-muted)] mt-1">Last 30 days</div>
        </Card>
        <Card className="border-[#F01E44]/35 bg-[#F01E44]/8">
          <div className="flex items-center justify-between text-xs font-semibold text-[var(--fn-ink)]">
            <span>AOV (Avg Order Value)</span>
            <ShoppingBag className="h-4 w-4" />
          </div>
          <div className="text-2xl font-bold mt-2">{formatInr(data.kpis.aov)}</div>
          <div className="text-[11px] text-[var(--fn-muted)] mt-1">
            Gross delivered ÷ orders
          </div>
        </Card>
      </div>

      {/* Secondary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4">
          <div className="text-xs text-[var(--fn-muted)] flex items-center gap-1.5">
            <PackageCheck className="h-3.5 w-3.5" /> Completed
          </div>
          <div className="text-xl font-bold mt-1">{data.kpis.completedOrders}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-[var(--fn-muted)]">Pending Fulfillment</div>
          <div className="text-xl font-bold mt-1">{data.kpis.pendingOrders}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-[var(--fn-muted)] flex items-center gap-1.5">
            <RotateCcw className="h-3.5 w-3.5" /> Return Rate
          </div>
          <div className="text-xl font-bold mt-1">{data.kpis.returnRatePercent}%</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-[var(--fn-muted)]">Pending Payout</div>
          <div className="text-xl font-bold mt-1">{formatInr(data.kpis.pendingPayout)}</div>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-8">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-[var(--fn-ink)]">7-Day Order Revenue</h2>
              <p className="text-xs text-[var(--fn-muted)]">Gross revenue from store fulfillment slices</p>
            </div>
            <Badge variant="neutral">INR</Badge>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.trendData}>
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: "#595959" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "#595959" }} axisLine={false} tickLine={false} tickFormatter={(v) => `₹${v}`} />
                <Tooltip formatter={(val: number) => [formatInr(val), "Revenue"]} />
                <Bar dataKey="revenue" fill="#161616" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="lg:col-span-4">
          <h2 className="text-sm font-bold text-[var(--fn-ink)] mb-1">Status Breakdown</h2>
          <p className="text-xs text-[var(--fn-muted)] mb-3">Live store fulfillment distribution</p>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={data.statusBreakdown} dataKey="value" nameKey="name" innerRadius={48} outerRadius={78} paddingAngle={3}>
                  {data.statusBreakdown.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-1.5 mt-2">
            {data.statusBreakdown.map((entry) => (
              <div key={entry.name} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 text-[var(--fn-muted)]">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: entry.color }} />
                  {entry.name}
                </span>
                <span className="font-semibold text-[var(--fn-ink)]">{entry.value}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
