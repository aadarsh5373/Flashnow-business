"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  Copy,
  KeyRound,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { Badge, Button, Card, Input, StatusBadge } from "@/components/ui";
import { formatDateTime, formatInr } from "@/lib/utils";
import type { StoreOrderViewDTO } from "@/lib/types";

const TABS = [
  { id: "all", label: "All" },
  { id: "new", label: "New" },
  { id: "ready", label: "Ready (OTP)" },
  { id: "assigned", label: "Rider Assigned" },
  { id: "transit", label: "In Transit" },
  { id: "completed", label: "Completed" },
  { id: "returns", label: "Returns" },
  { id: "rejected", label: "Rejected" },
];

const VALID_TAB_IDS = new Set(TABS.map((t) => t.id));

function StoreOrdersContent() {
  const searchParams = useSearchParams();
  const initialTab = searchParams.get("tab") ?? "all";
  const [tab, setTab] = useState(VALID_TAB_IDS.has(initialTab) ? initialTab : "all");
  const [orders, setOrders] = useState<StoreOrderViewDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  useEffect(() => {
    const paramTab = searchParams.get("tab");
    if (paramTab && VALID_TAB_IDS.has(paramTab)) {
      setTab(paramTab);
    }
  }, [searchParams]);

  const loadOrders = useCallback(async (selectedTab: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/store/orders?tab=${selectedTab}`);
      const data = await res.json();
      if (res.ok) setOrders(data.orders ?? []);
      else setToast(data.error ?? "Failed to load orders");
    } catch {
      setToast("Network error loading orders");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOrders(tab);
  }, [tab, loadOrders]);

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  }

  async function confirmOrder(id: string) {
    setBusyId(id);
    const res = await fetch(`/api/store/orders/${id}/confirm`, { method: "POST" });
    const data = await res.json();
    setBusyId(null);
    if (res.ok) {
      notify(
        `Order confirmed! Pickup OTP: ${data.pickupOtp}${
          data.assignment?.assigned ? ` · Assigned to ${data.assignment.riderName}` : " · Queued for rider"
        }`
      );
      loadOrders(tab);
    } else {
      notify(data.error ?? "Failed to confirm");
    }
  }

  async function regenerateOtp(id: string) {
    setBusyId(id);
    const res = await fetch(`/api/store/orders/${id}/otp/regenerate`, { method: "POST" });
    const data = await res.json();
    setBusyId(null);
    if (res.ok) {
      notify(`New Pickup OTP generated: ${data.pickupOtp}`);
      loadOrders(tab);
    } else {
      notify(data.error ?? "Could not regenerate OTP");
    }
  }

  async function submitReject(id: string) {
    if (rejectReason.trim().length < 4) {
      notify("Enter a rejection reason (at least 4 characters)");
      return;
    }
    setBusyId(id);
    const res = await fetch(`/api/store/orders/${id}/reject`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: rejectReason.trim() }),
    });
    const d = await res.json().catch(() => ({}));
    setBusyId(null);
    if (res.ok) {
      setRejectingId(null);
      setRejectReason("");
      notify("Order rejected & refund/reroute flagged.");
      loadOrders(tab);
    } else {
      notify(d.error ?? "Failed to reject order");
    }
  }

  async function verifyReturn(id: string, decision: "QC_PASSED" | "QC_FAILED") {
    setBusyId(id);
    const res = await fetch(`/api/store/returns/${id}/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision }),
    });
    const data = await res.json().catch(() => ({}));
    setBusyId(null);
    if (res.ok) {
      notify(
        decision === "QC_PASSED"
          ? `QC Passed! Credit note ${data.creditNote?.invoiceNumber ?? ""} generated.`
          : "Marked QC Failed — Ops notified."
      );
      loadOrders(tab);
    } else {
      notify(data.error ?? "Failed to verify return");
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Live Orders & Pickup OTP</h1>
          <p className="text-xs text-[var(--fn-muted)] mt-0.5">
            Confirm stock to generate a secure 6-digit Pickup OTP. Riders cannot view customer address until OTP is verified.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => loadOrders(tab)}>
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </Button>
      </div>

      {toast && (
        <div className="rounded-xl bg-[#161616] text-white border border-[#F01E44]/40 px-4 py-2.5 text-xs font-semibold flex items-center justify-between">
          <span>{toast}</span>
          <button onClick={() => setToast(null)} className="text-white/70 hover:text-white cursor-pointer">
            ✕
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-semibold border transition-colors cursor-pointer ${
              tab === t.id
                ? "bg-[#161616] text-white border-[#161616] dark:bg-[#F01E44] dark:text-white dark:border-[#F01E44]"
                : "bg-[var(--fn-surface)] text-[var(--fn-muted)] border-[var(--fn-border)] hover:text-[var(--fn-ink)]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Order Cards */}
      <div className="space-y-3">
        {loading ? (
          <Card className="p-8 text-center text-sm text-[var(--fn-muted)]">
            Loading orders...
          </Card>
        ) : orders.length === 0 ? (
          <Card className="p-8 text-center text-sm text-[var(--fn-muted)]">
            No orders in this tab right now.
          </Card>
        ) : (
          orders.map((order) => {
            const otp = order.dispatchJob?.pickupOtpVisible;
            return (
              <Card key={order.id} className="space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-bold text-[var(--fn-ink)]">#{order.orderNumber}</span>
                    <StatusBadge status={order.status} />
                    <Badge variant={order.slotType === "blitz" ? "accent" : "neutral"}>
                      {order.slotType === "blitz" ? "Blitz 45m" : "Standard 90m"}
                    </Badge>
                    {order.tryAndBuy && <Badge variant="info">Try & Buy 15m</Badge>}
                    {order.isFragile && <Badge variant="warn">Fragile</Badge>}
                    {order.isCod && <Badge variant="dark">COD {formatInr(order.codAmount)}</Badge>}
                  </div>
                  <div className="text-right">
                    <div className="text-base font-bold">{formatInr(order.total)}</div>
                    <div className="text-[11px] text-[var(--fn-muted)]">
                      {order.totalWeightKg} kg · {order.bagCount} bag(s) · {formatDateTime(order.createdAt)}
                    </div>
                  </div>
                </div>

                {/* Items Checklist */}
                <div className="rounded-xl bg-[var(--fn-container)] border border-[var(--fn-border)] p-3 divide-y divide-[var(--fn-border)]">
                  {order.items.map((item) => (
                    <div key={item.id} className="flex items-center justify-between py-2 first:pt-0 last:pb-0 text-xs">
                      <div className="space-y-0.5">
                        <div className="font-semibold text-[var(--fn-ink)]">
                          {item.quantity}× {item.productName}
                        </div>
                        <div className="text-[var(--fn-muted)]">
                          SKU: {item.sku} · Size {item.size} · {item.color ?? "Std"} · {item.weightKg} kg · Stock: {item.currentStock}
                        </div>
                      </div>
                      <div className="font-semibold">{formatInr(item.unitPrice * item.quantity)}</div>
                    </div>
                  ))}
                </div>

                {/* Pickup OTP Box */}
                {otp && (
                  <div className="rounded-2xl bg-[#161616] text-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F01E44] text-white">
                        <KeyRound className="h-5 w-5" />
                      </div>
                      <div>
                        <div className="text-[11px] uppercase tracking-wider text-white/60 font-semibold">
                          Store → Rider Pickup OTP
                        </div>
                        <div className="text-2xl font-extrabold tracking-[0.25em] text-[#F01E44]">
                          {otp}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {order.dispatchJob?.riderName && (
                        <div className="text-xs text-white/80 mr-2">
                          Rider: <strong>{order.dispatchJob.riderName}</strong> ({order.dispatchJob.riderVehicle})
                        </div>
                      )}
                      <Button
                        size="sm"
                        variant="accent"
                        onClick={() => {
                          navigator.clipboard?.writeText(otp);
                          notify(`Copied OTP ${otp}`);
                        }}
                      >
                        <Copy className="h-3.5 w-3.5" /> Copy
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busyId === order.id}
                        onClick={() => regenerateOtp(order.id)}
                      >
                        <RefreshCw className="h-3.5 w-3.5" /> Regenerate
                      </Button>
                    </div>
                  </div>
                )}

                {order.dispatchJob?.pickupVerifiedAt && (
                  <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300 font-medium">
                    <ShieldCheck className="h-4 w-4" />
                    Pickup OTP verified by {order.dispatchJob.riderName ?? "rider"} at{" "}
                    {formatDateTime(order.dispatchJob.pickupVerifiedAt)} — customer address unlocked.
                  </div>
                )}

                {/* Actions */}
                {["NEW", "STORE_CONFIRMED"].includes(order.status) && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Button
                      variant="accent"
                      size="sm"
                      disabled={busyId === order.id}
                      onClick={() => confirmOrder(order.id)}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Verify Stock, Confirm & Generate OTP
                    </Button>
                    {rejectingId === order.id ? (
                      <div className="flex items-center gap-2">
                        <Input
                          value={rejectReason}
                          onChange={(e) => setRejectReason(e.target.value)}
                          placeholder="Reason (e.g. out of stock)"
                          className="h-8 w-56 text-xs"
                        />
                        <Button size="sm" variant="danger" onClick={() => submitReject(order.id)}>
                          Confirm Reject
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setRejectingId(null)}>
                          Cancel
                        </Button>
                      </div>
                    ) : (
                      <Button size="sm" variant="secondary" onClick={() => setRejectingId(order.id)}>
                        <XCircle className="h-4 w-4" /> Reject
                      </Button>
                    )}
                  </div>
                )}

                {order.status === "RETURN_REQUESTED" && order.returnQcStatus === "PENDING" && (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="text-xs">
                      <div className="font-bold flex items-center gap-1.5">
                        <RotateCcw className="h-3.5 w-3.5" /> Return Verification Needed
                      </div>
                      <div className="text-[var(--fn-muted)] mt-0.5">{order.returnReason}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="accent"
                        disabled={busyId === order.id}
                        onClick={() => verifyReturn(order.id, "QC_PASSED")}
                      >
                        QC Passed · Issue Credit Note
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        disabled={busyId === order.id}
                        onClick={() => verifyReturn(order.id, "QC_FAILED")}
                      >
                        QC Failed
                      </Button>
                    </div>
                  </div>
                )}

                {order.rejectionReason && (
                  <div className="text-xs text-rose-700 dark:text-rose-300">
                    <strong>Rejection reason:</strong> {order.rejectionReason}
                  </div>
                )}
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}

export default function StoreOrdersPage() {
  return (
    <Suspense
      fallback={
        <div className="text-sm text-[var(--fn-muted)] py-8">Loading orders...</div>
      }
    >
      <StoreOrdersContent />
    </Suspense>
  );
}
