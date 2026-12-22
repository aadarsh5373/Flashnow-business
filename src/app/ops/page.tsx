"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bike,
  Clock,
  Play,
  RefreshCw,
  SlidersHorizontal,
  Zap,
  Store,
} from "lucide-react";
import { Badge, Button, Card, ProgressBar } from "@/components/ui";
import { formatDuration } from "@/lib/utils";

interface FleetData {
  ruleConfig: {
    presetName: string;
    version: number;
    autoDispatchEnabled: boolean;
    updatedAt: string;
  };
  stats: {
    onlineRiders: number;
    totalRiders: number;
    activeOrders: number;
    queuedJobs: number;
    pendingStores: number;
    deliveredToday: number;
  };
  riders: Array<{
    id: string;
    name: string;
    vehicleType: string;
    zoneId: string;
    isOnline: boolean;
    isOnBreak: boolean;
    cashInHand: number;
    idleMinutes: number;
    effectiveMaxWeightKg: number;
    effectiveMaxOrders: number;
    decision: {
      action: string;
      reasonCode: string;
      explanation: string;
      metrics: {
        heldWeightKg: number;
        heldOrderCount: number;
        weightFillPercent: number;
      };
    } | null;
    activeJobs: Array<{
      jobId: string;
      orderNumber: string;
      state: string;
      weightKg: number;
      customerLocationUnlocked: boolean;
      isLockedOut: boolean;
    }>;
  }>;
  queuedJobs: Array<{
    jobId: string;
    orderNumber: string;
    storeName: string;
    weightKg: number;
    slotType: string;
    waitingMinutes: number;
  }>;
  alerts: Array<{ level: "warn" | "critical"; title: string; detail: string }>;
}

export default function OpsLiveFleetPage() {
  const [data, setData] = useState<FleetData | null>(null);
  const [tickMsg, setTickMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/ops/fleet");
    if (res.ok) setData(await res.json());
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, 15000);
    return () => clearInterval(id);
  }, [load]);

  async function runTick() {
    const res = await fetch("/api/ops/tick", { method: "POST" });
    const d = await res.json();
    setTickMsg(
      res.ok
        ? `Dispatch ticker executed (${d.actions?.length ?? 0} action(s) triggered).`
        : "Ticker failed"
    );
    load();
    setTimeout(() => setTickMsg(null), 4000);
  }

  if (!data) {
    return <div className="text-sm text-[var(--fn-muted)]">Loading live fleet monitor...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">Live Fleet & Dispatch Monitor</h1>
            <Badge variant={data.ruleConfig.autoDispatchEnabled ? "accent" : "danger"}>
              {data.ruleConfig.autoDispatchEnabled
                ? `Auto-Dispatch ON · ${data.ruleConfig.presetName} (v${data.ruleConfig.version})`
                : "AUTO-DISPATCH PAUSED"}
            </Badge>
          </div>
          <p className="text-xs text-[var(--fn-muted)] mt-1">
            Real-time rider loads, wait timers, explainable engine decisions, and active operational alerts.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button variant="secondary" size="sm" className="whitespace-nowrap" onClick={runTick}>
            <Play className="h-3.5 w-3.5 shrink-0" /> Run 60s Ticker
          </Button>
          <Button variant="secondary" size="sm" onClick={load} aria-label="Refresh fleet" title="Refresh fleet">
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
          <Link
            href="/ops/rules"
            className="inline-flex items-center justify-center gap-2 h-8 px-3 text-xs rounded-lg font-semibold whitespace-nowrap bg-[#F01E44] text-white hover:bg-[#D4183B] transition-colors"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" /> Edit Live Rules
          </Link>
        </div>
      </div>

      {tickMsg && (
        <div className="rounded-xl bg-[#161616] text-white border border-[#F01E44]/40 px-4 py-2 text-xs font-semibold">
          {tickMsg}
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <Card className="p-4">
          <div className="text-xs text-[var(--fn-muted)]">Online Riders</div>
          <div className="text-2xl font-bold mt-1">
            {data.stats.onlineRiders} <span className="text-sm font-normal text-[var(--fn-muted)]">/ {data.stats.totalRiders}</span>
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-[var(--fn-muted)]">Active Orders</div>
          <div className="text-2xl font-bold mt-1">{data.stats.activeOrders}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-[var(--fn-muted)]">Queued Pickups</div>
          <div className="text-2xl font-bold mt-1">{data.stats.queuedJobs}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-[var(--fn-muted)]">Pending Stores</div>
          <div className="text-2xl font-bold mt-1 flex items-center gap-2">
            {data.stats.pendingStores}
            {data.stats.pendingStores > 0 && (
              <Link href="/ops/stores" className="text-[11px] font-semibold underline text-[var(--fn-ink)]">
                Review
              </Link>
            )}
          </div>
        </Card>
        <Card className="p-4 bg-[#F01E44]/10 border-[#F01E44]/35">
          <div className="text-xs font-semibold">Delivered Today</div>
          <div className="text-2xl font-bold mt-1">{data.stats.deliveredToday}</div>
        </Card>
      </div>

      {/* Alerts */}
      {data.alerts.length > 0 && (
        <div className="space-y-2">
          {data.alerts.map((al, idx) => (
            <div
              key={idx}
              className={`rounded-2xl border p-3.5 flex items-start gap-3 text-xs ${
                al.level === "critical"
                  ? "bg-rose-500/10 border-rose-500/30 text-rose-800 dark:text-rose-200"
                  : "bg-amber-500/10 border-amber-500/30 text-amber-900 dark:text-amber-200"
              }`}
            >
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">{al.title}</div>
                <div className="opacity-85 mt-0.5">{al.detail}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Rider Cards */}
      <div className="grid lg:grid-cols-3 gap-4">
        {data.riders.map((rider) => {
          const w = rider.decision?.metrics.heldWeightKg ?? 0;
          const cnt = rider.decision?.metrics.heldOrderCount ?? 0;
          const action = rider.decision?.action ?? "WAIT_FOR_MORE";
          return (
            <Card key={rider.id} className="space-y-3">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#161616] text-[#F01E44]">
                    <Bike className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-sm font-bold">{rider.name}</div>
                    <div className="text-[11px] text-[var(--fn-muted)]">
                      {rider.vehicleType.replace("_", " ")} · {rider.zoneId}
                    </div>
                  </div>
                </div>
                <Badge variant={rider.isOnline ? "success" : "neutral"}>
                  {rider.isOnline ? (rider.isOnBreak ? "BREAK" : "ONLINE") : "OFFLINE"}
                </Badge>
              </div>

              <div className="space-y-2 text-xs">
                <div className="space-y-1">
                  <div className="flex justify-between">
                    <span className="text-[var(--fn-muted)]">Weight Load</span>
                    <span className="font-bold">
                      {w} / {rider.effectiveMaxWeightKg} kg
                    </span>
                  </div>
                  <ProgressBar
                    value={w}
                    max={rider.effectiveMaxWeightKg}
                    tone={w >= rider.effectiveMaxWeightKg * 0.9 ? "accent" : "dark"}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-[var(--fn-muted)]">
                  <span>
                    Orders: <strong className="text-[var(--fn-ink)]">{cnt}/{rider.effectiveMaxOrders}</strong>
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock className="h-3 w-3" /> Idle {formatDuration(rider.idleMinutes)}
                  </span>
                </div>
              </div>

              {rider.decision && (
                <div
                  className={`rounded-xl p-3 text-xs space-y-1 border ${
                    action === "GO_FOR_DELIVERY"
                      ? "bg-[#F01E44]/10 border-[#F01E44]/35"
                      : action === "DELIVER_NEARBY"
                        ? "bg-sky-500/12 border-sky-500/30"
                        : "bg-[var(--fn-elevated)] border-[var(--fn-border)]"
                  }`}
                >
                  <div className="font-bold flex items-center gap-1 text-[11px] uppercase tracking-wider">
                    <Zap className="h-3 w-3 text-[#F01E44] fill-[#F01E44]" /> {rider.decision.reasonCode.replace(/_/g, " ")}
                  </div>
                  <p className="text-[11px] text-[var(--fn-ink)]/90 leading-relaxed">
                    {rider.decision.explanation}
                  </p>
                </div>
              )}

              <div className="flex flex-wrap gap-1.5 pt-1">
                {rider.activeJobs.map((j) => (
                  <Badge
                    key={j.jobId}
                    variant={j.isLockedOut ? "danger" : j.customerLocationUnlocked ? "info" : "warn"}
                  >
                    #{j.orderNumber} · {j.customerLocationUnlocked ? "Picked" : "OTP Lock"}
                  </Badge>
                ))}
              </div>
            </Card>
          );
        })}
      </div>

      {/* Queued Jobs */}
      {data.queuedJobs.length > 0 && (
        <Card className="p-0 overflow-x-auto">
          <div className="px-4 py-3 border-b border-[var(--fn-border)] flex items-center justify-between">
            <span className="text-sm font-bold flex items-center gap-2">
              <Store className="h-4 w-4" /> Unassigned Ready Pickups ({data.queuedJobs.length})
            </span>
            <Link href="/ops/riders" className="text-xs font-semibold underline">
              Assign manually →
            </Link>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--fn-border)] bg-[var(--fn-elevated)]/60 text-[var(--fn-muted)] uppercase text-[11px]">
              <tr>
                <th className="py-2.5 px-4">Order</th>
                <th className="py-2.5 px-4">Store</th>
                <th className="py-2.5 px-4">Weight</th>
                <th className="py-2.5 px-4">Slot</th>
                <th className="py-2.5 px-4">Waiting</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--fn-border)]">
              {data.queuedJobs.map((q) => (
                <tr key={q.jobId}>
                  <td className="py-2.5 px-4 font-bold whitespace-nowrap">#{q.orderNumber}</td>
                  <td className="py-2.5 px-4">{q.storeName}</td>
                  <td className="py-2.5 px-4">{q.weightKg} kg</td>
                  <td className="py-2.5 px-4 uppercase">{q.slotType}</td>
                  <td className="py-2.5 px-4">{q.waitingMinutes}m</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
