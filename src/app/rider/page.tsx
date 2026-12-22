"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Lock,
  MapPin,
  Navigation,
  Phone,
  RefreshCw,
  ShieldCheck,
  Zap,
  Store,
  Timer,
  Unlock,
} from "lucide-react";
import { Badge, Button, Card, Input, ProgressBar, StatusBadge } from "@/components/ui";
import { formatDuration, formatInr } from "@/lib/utils";
import type { RiderStopDTO } from "@/lib/types";

interface RiderActiveResponse {
  rider: {
    id: string;
    name: string;
    vehicleType: string;
    zoneId: string;
    isOnline: boolean;
    isOnBreak: boolean;
    cashInHand: number;
  };
  hud: {
    heldWeightKg: number;
    maxWeightKg: number;
    weightFillPercent: number;
    heldOrderCount: number;
    maxOrdersPerBatch: number;
    heldBags: number;
    maxBagsPerRider: number;
    idleMinutes: number;
    idleLimitMinutes: number;
    activeBadges: string[];
  };
  decision: {
    action: string;
    reasonCode: string;
    explanation: string;
  } | null;
  stops: RiderStopDTO[];
}

export default function RiderActivePage() {
  const [data, setData] = useState<RiderActiveResponse | null>(null);
  const [otpInputs, setOtpInputs] = useState<Record<string, string>>({});
  const [deliveryOtpInputs, setDeliveryOtpInputs] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<{ msg: string; error?: boolean } | null>(null);
  const [busyJobId, setBusyJobId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/rider/active");
    if (res.ok) setData(await res.json());
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, 15000);
    return () => clearInterval(id);
  }, [load]);

  function notify(msg: string, error = false) {
    setToast({ msg, error });
    setTimeout(() => setToast(null), 4500);
  }

  async function setShift(status: "ONLINE" | "BREAK" | "OFFLINE") {
    const res = await fetch("/api/rider/shift", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const d = await res.json();
    if (!res.ok) {
      notify(d.error ?? "Unable to update shift", true);
      return;
    }
    notify(`Shift updated: ${status}`);
    load();
  }

  async function arriveStore(jobId: string) {
    setBusyJobId(jobId);
    const res = await fetch(`/api/rider/jobs/${jobId}/arrive-store`, { method: "POST" });
    const d = await res.json().catch(() => ({}));
    setBusyJobId(null);
    if (res.ok) {
      notify("Marked arrived at store. Request 6-digit Pickup OTP.");
      load();
    } else {
      notify(d.error ?? "Failed to mark arrival", true);
    }
  }

  async function verifyPickupOtp(jobId: string) {
    const otp = (otpInputs[jobId] ?? "").trim();
    if (!/^\d{6}$/.test(otp)) {
      notify("Enter a 6-digit Pickup OTP from the store manager", true);
      return;
    }
    setBusyJobId(jobId);
    const res = await fetch(`/api/rider/jobs/${jobId}/verify-pickup-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ otp }),
    });
    const d = await res.json();
    setBusyJobId(null);
    if (!res.ok) {
      notify(d.error ?? "Invalid Pickup OTP", true);
      load();
      return;
    }
    notify("Pickup OTP verified! Customer address & phone unlocked.");
    setOtpInputs((prev) => ({ ...prev, [jobId]: "" }));
    load();
  }

  async function startTrial(jobId: string) {
    setBusyJobId(jobId);
    const res = await fetch(`/api/rider/jobs/${jobId}/start-trial`, { method: "POST" });
    const d = await res.json().catch(() => ({}));
    setBusyJobId(null);
    if (res.ok) {
      notify("15-min Doorstep Trial timer started.");
      load();
    } else {
      notify(d.error ?? "Failed to start trial timer", true);
    }
  }

  async function completeDelivery(jobId: string) {
    const otp = (deliveryOtpInputs[jobId] ?? "").trim();
    setBusyJobId(jobId);
    const res = await fetch(`/api/rider/jobs/${jobId}/complete-delivery`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ otp, codCollected: true }),
    });
    const d = await res.json();
    setBusyJobId(null);
    if (!res.ok) {
      notify(d.error ?? "Failed to complete delivery", true);
      return;
    }
    notify(`Delivered! Earned ₹${d.payoutEarned} · Invoice ${d.invoiceNumber ?? ""}`);
    load();
  }

  if (!data) {
    return <div className="text-sm text-[var(--fn-muted)] py-8 text-center">Loading rider shift...</div>;
  }

  const { rider, hud, decision, stops } = data;
  const shiftState = !rider.isOnline ? "OFFLINE" : rider.isOnBreak ? "BREAK" : "ONLINE";

  return (
    <div className="space-y-4">
      {/* Shift Control Bar */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold leading-tight">{rider.name}</h1>
          <p className="text-[11px] text-[var(--fn-muted)]">
            {rider.vehicleType.replace("_", " ")} · {rider.zoneId} · COD {formatInr(rider.cashInHand)}
          </p>
        </div>
        <button
          onClick={load}
          aria-label="Refresh shift"
          title="Refresh shift"
          className="p-2 rounded-xl border border-[var(--fn-border)] bg-[var(--fn-surface)] cursor-pointer"
        >
          <RefreshCw className="h-4 w-4" />
        </button>
      </div>

      <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-[var(--fn-border)] bg-[var(--fn-surface)] p-1">
        {(["ONLINE", "BREAK", "OFFLINE"] as const).map((st) => (
          <button
            key={st}
            onClick={() => setShift(st)}
            className={`py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              shiftState === st
                ? st === "ONLINE"
                  ? "bg-[#F01E44] text-white"
                  : st === "BREAK"
                    ? "bg-amber-500 text-white"
                    : "bg-[#171717] text-white"
                : "text-[var(--fn-muted)] hover:bg-[var(--fn-elevated)]"
            }`}
          >
            {st === "ONLINE" ? "Go Online" : st === "BREAK" ? "Break" : "Go Offline"}
          </button>
        ))}
      </div>

      {toast && (
        <div
          className={`rounded-xl px-3.5 py-2.5 text-xs font-semibold ${
            toast.error
              ? "bg-rose-600 text-white"
              : "bg-[#161616] text-white border border-[#F01E44]/40"
          }`}
        >
          {toast.msg}
        </div>
      )}

      {/* Sticky Live Load HUD */}
      <Card className="p-4 space-y-3 bg-[var(--fn-surface)]">
        <div className="flex items-center justify-between text-xs font-bold">
          <span>LIVE LOAD HUD</span>
          <span className="text-[var(--fn-muted)] flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" />
            Idle {formatDuration(hud.idleMinutes)} / {formatDuration(hud.idleLimitMinutes)}
          </span>
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-xs">
            <span className="text-[var(--fn-muted)]">Weight Capacity</span>
            <span className="font-bold">
              {hud.heldWeightKg} / {hud.maxWeightKg} kg ({hud.weightFillPercent}%)
            </span>
          </div>
          <ProgressBar
            value={hud.heldWeightKg}
            max={hud.maxWeightKg}
            tone={hud.weightFillPercent >= 90 ? "accent" : "dark"}
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-xs">
            <span className="text-[var(--fn-muted)]">Order Batch Count</span>
            <span className="font-bold">
              {hud.heldOrderCount} / {hud.maxOrdersPerBatch} orders · {hud.heldBags}/{hud.maxBagsPerRider} bags
            </span>
          </div>
          <ProgressBar value={hud.heldOrderCount} max={hud.maxOrdersPerBatch} tone="dark" />
        </div>

        <div className="flex flex-wrap gap-1.5 pt-1">
          {hud.activeBadges.map((b) => (
            <Badge key={b} variant="neutral">
              {b}
            </Badge>
          ))}
        </div>
      </Card>

      {/* Smart Next-Action Banner */}
      {decision && (
        <div
          className={`rounded-2xl p-4 space-y-1 border ${
            decision.action === "GO_FOR_DELIVERY"
              ? "bg-[#F01E44] text-white border-[#D4183B]"
              : decision.action === "DELIVER_NEARBY"
                ? "bg-sky-600 text-white border-sky-700"
                : "bg-[#161616] text-white border-[#161616]"
          }`}
        >
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider opacity-80">
            <Zap className="h-3.5 w-3.5 fill-current" />
            Next Action · {decision.reasonCode.replace(/_/g, " ")}
          </div>
          <p className="text-xs font-medium leading-relaxed">{decision.explanation}</p>
        </div>
      )}

      {/* Stop Cards (Progressive Reveal) */}
      <div className="space-y-3">
        <div className="text-xs font-bold uppercase tracking-wider text-[var(--fn-muted)]">
          Assigned Stops ({stops.length})
        </div>

        {stops.length === 0 ? (
          <Card className="p-6 text-center text-xs text-[var(--fn-muted)]">
            No active stops assigned right now. Stay online to receive batches.
          </Card>
        ) : (
          stops.map((stop) => {
            const locked = !stop.customerLocationUnlocked || !stop.customer;
            return (
              <Card key={stop.jobId} className="p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-extrabold whitespace-nowrap">#{stop.orderNumber}</span>
                    <StatusBadge status={stop.orderStatus} />
                  </div>
                  <Badge variant={locked ? "warn" : "success"} className="whitespace-nowrap">
                    {locked ? <Lock className="h-3 w-3 shrink-0" /> : <Unlock className="h-3 w-3 shrink-0" />}
                    {locked ? "Customer Locked" : "Unlocked"}
                  </Badge>
                </div>

                {/* Store Stop Info (Always Visible) */}
                <div className="rounded-xl bg-[var(--fn-container)] border border-[var(--fn-border)] p-3 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between font-bold">
                    <span className="flex items-center gap-1.5">
                      <Store className="h-3.5 w-3.5" /> {stop.store.name}
                    </span>
                    <span className="text-[var(--fn-muted)]">{stop.distanceToStoreKm} km</span>
                  </div>
                  <div className="text-[var(--fn-muted)]">{stop.store.address}</div>
                  {stop.store.pickupInstructions && (
                    <div className="text-[11px] bg-[var(--fn-elevated)] rounded-lg px-2 py-1">
                      Note: {stop.store.pickupInstructions}
                    </div>
                  )}
                  <div className="flex items-center justify-between pt-1">
                    <span>
                      <strong>{stop.weightKg} kg</strong> · {stop.itemCount} item(s) · Payout{" "}
                      <strong>₹{stop.payoutAmount}</strong>
                    </span>
                    <a
                      href={`https://maps.google.com/?q=${stop.store.lat},${stop.store.lng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-semibold underline"
                    >
                      <Navigation className="h-3 w-3" /> Map
                    </a>
                  </div>
                </div>

                {/* LOCKED State: Require Pickup OTP */}
                {locked ? (
                  <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-amber-900 dark:text-amber-200">
                      <Lock className="h-3.5 w-3.5 shrink-0" />
                      Customer address, phone & GPS coordinates are hidden by the server until Pickup OTP is verified.
                    </div>

                    {stop.isLockedOut ? (
                      <div className="text-xs font-bold text-rose-700">
                        Job locked after too many wrong OTP tries. Ask Team Operations to unlock.
                      </div>
                    ) : (
                      <>
                        {stop.state === "ASSIGNED" && (
                          <Button
                            size="sm"
                            variant="secondary"
                            className="w-full"
                            disabled={busyJobId === stop.jobId}
                            onClick={() => arriveStore(stop.jobId)}
                          >
                            <MapPin className="h-3.5 w-3.5" /> I Have Arrived at Store
                          </Button>
                        )}
                        <div className="flex gap-2">
                          <Input
                            placeholder="6-digit Pickup OTP"
                            maxLength={6}
                            inputMode="numeric"
                            value={otpInputs[stop.jobId] ?? ""}
                            onChange={(e) =>
                              setOtpInputs((prev) => ({
                                ...prev,
                                [stop.jobId]: e.target.value.replace(/\D/g, ""),
                              }))
                            }
                            className="tracking-[0.2em] font-bold text-center"
                          />
                          <Button
                            variant="accent"
                            disabled={busyJobId === stop.jobId}
                            onClick={() => verifyPickupOtp(stop.jobId)}
                          >
                            Verify
                          </Button>
                        </div>
                        <div className="text-[10px] text-[var(--fn-muted)]">
                          Demo hint: View Pickup OTP in Store Portal (e.g. FN-1048 → 482910). Attempts: {stop.pickupOtpAttempts}
                        </div>
                      </>
                    )}
                  </div>
                ) : (
                  /* UNLOCKED State: Customer Details & Delivery OTP */
                  <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold flex items-center gap-1.5 text-emerald-900 dark:text-emerald-200">
                        <ShieldCheck className="h-4 w-4" /> Deliver to {stop.customer!.name}
                      </span>
                      <span className="font-semibold">{stop.customer!.distanceKm} km</span>
                    </div>
                    <div className="text-[var(--fn-ink)]">{stop.customer!.address}</div>
                    {stop.customer!.deliveryNotes && (
                      <div className="text-[11px] text-[var(--fn-muted)]">
                        Note: {stop.customer!.deliveryNotes}
                      </div>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="inline-flex items-center gap-1 font-semibold">
                        <Phone className="h-3.5 w-3.5" /> {stop.customer!.maskedPhone}
                      </span>
                      <div className="flex items-center gap-2">
                        {stop.isCod && <Badge variant="dark">Collect COD {formatInr(stop.codAmount)}</Badge>}
                        {stop.tryAndBuy && <Badge variant="accent">Try & Buy 15m</Badge>}
                        <a
                          href={`https://maps.google.com/?q=${stop.customer!.lat},${stop.customer!.lng}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-semibold underline"
                        >
                          <Navigation className="h-3 w-3" /> Navigate
                        </a>
                      </div>
                    </div>

                    {stop.tryAndBuy && !stop.trialStartedAt && (
                      <Button
                        size="sm"
                        variant="secondary"
                        className="w-full"
                        onClick={() => startTrial(stop.jobId)}
                      >
                        <Timer className="h-3.5 w-3.5" /> Start 15-Min Doorstep Trial
                      </Button>
                    )}
                    {stop.trialStartedAt && (
                      <div className="rounded-lg bg-[#F01E44] text-white px-2.5 py-1.5 font-bold flex items-center gap-1.5">
                        <Timer className="h-3.5 w-3.5" /> Doorstep Trial Active (started {new Date(stop.trialStartedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })})
                      </div>
                    )}

                    <div className="flex gap-2 pt-1">
                      <Input
                        placeholder="Delivery OTP"
                        maxLength={6}
                        inputMode="numeric"
                        value={deliveryOtpInputs[stop.jobId] ?? ""}
                        onChange={(e) =>
                          setDeliveryOtpInputs((prev) => ({
                            ...prev,
                            [stop.jobId]: e.target.value.replace(/\D/g, ""),
                          }))
                        }
                        className="tracking-[0.2em] font-bold text-center bg-white dark:bg-[#1D1C1A]"
                      />
                      <Button
                        variant="primary"
                        disabled={busyJobId === stop.jobId}
                        onClick={() => completeDelivery(stop.jobId)}
                      >
                        <CheckCircle2 className="h-4 w-4" /> Deliver
                      </Button>
                    </div>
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
