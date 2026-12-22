"use client";

import React, { useCallback, useEffect, useState } from "react";
import { FlaskConical, Power, Save, Zap } from "lucide-react";
import { Badge, Button, Card, Input, ToggleSwitch } from "@/components/ui";
import { DEFAULT_DISPATCH_RULES, RULE_PRESETS, type DispatchRules, type PresetName } from "@/lib/rules";
import type { DispatchDecision } from "@/lib/dispatchEngine";

export default function OpsRulesPage() {
  const [rules, setRules] = useState<DispatchRules>(DEFAULT_DISPATCH_RULES);
  const [version, setVersion] = useState(1);
  const [presetName, setPresetName] = useState<string>("Normal");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Simulator state
  const [sim, setSim] = useState({
    heldWeightKg: 6,
    heldOrderCount: 2,
    heldBags: 2,
    minutesSinceLastOrder: 40,
    minEtaMinutes: 45,
    maxOrderValue: 3500,
    nearbyDeliveryDistanceKm: 3.0,
    hasCandidatePickup: true,
    candidateWeightKg: 2.5,
    candidateStoreDistanceKm: 1.2,
    cashInHand: 500,
    candidateIsCod: false,
    candidateCodAmount: 0,
  });
  const [simResult, setSimResult] = useState<DispatchDecision | null>(null);

  const loadRules = useCallback(async () => {
    const res = await fetch("/api/ops/rules");
    if (res.ok) {
      const d = await res.json();
      setRules(d.config.rules);
      setVersion(d.config.version);
      setPresetName(d.config.presetName);
    }
  }, []);

  useEffect(() => {
    loadRules();
  }, [loadRules]);

  const runSimulation = useCallback(
    async (currentRules: DispatchRules, simInput: typeof sim) => {
      const res = await fetch("/api/ops/rules/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...simInput, rulesOverride: currentRules }),
      });
      if (res.ok) {
        const d = await res.json();
        setSimResult(d.decision);
      }
    },
    []
  );

  useEffect(() => {
    runSimulation(rules, sim);
  }, [rules, sim, runSimulation]);

  function update<K extends keyof DispatchRules>(key: K, val: DispatchRules[K]) {
    setRules((prev) => ({ ...prev, [key]: val }));
  }

  async function saveLive() {
    setSaving(true);
    const res = await fetch("/api/ops/rules", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rules, presetName, note: note || undefined }),
    });
    const d = await res.json();
    setSaving(false);
    if (res.ok) {
      setVersion(d.config.version);
      setNote("");
      setToast(
        `Saved & applied live as v${d.config.version}! Cache invalidated (${d.changedKeys?.length ?? 0} field(s) changed).`
      );
    } else {
      setToast(d.error ?? "Failed to save rule configuration.");
    }
    setTimeout(() => setToast(null), 5000);
  }

  async function applyPreset(name: PresetName) {
    const res = await fetch("/api/ops/rules/preset", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ presetName: name }),
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok) {
      setRules(d.config.rules);
      setVersion(d.config.version);
      setPresetName(name);
      setToast(`Applied preset "${name}" live as v${d.config.version}.`);
    } else {
      setToast(d.error ?? `Failed to apply preset "${name}".`);
    }
    setTimeout(() => setToast(null), 4500);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">Dispatch Rules & Feature Switches</h1>
            <Badge variant="dark">v{version} · {presetName}</Badge>
          </div>
          <p className="text-xs text-[var(--fn-muted)] mt-1">
            Zero-deploy control over weight batching, order caps, nearby interleave, 2h–3h idle release, SLA overrides, and OTP gates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5">
            <Power className="h-3.5 w-3.5 text-rose-600" />
            <span className="text-xs font-bold text-rose-700 dark:text-rose-300">Auto-Dispatch</span>
            <ToggleSwitch
              checked={rules.autoDispatchEnabled}
              onChange={(v) => update("autoDispatchEnabled", v)}
              danger={!rules.autoDispatchEnabled}
              label="Global auto-dispatch kill switch"
            />
          </div>
          <Button variant="accent" disabled={saving} onClick={saveLive}>
            <Save className="h-4 w-4" />
            {saving ? "Saving..." : "Save & Apply Live"}
          </Button>
        </div>
      </div>

      {toast && (
        <div className="rounded-xl bg-[#161616] text-white border border-[#F01E44]/40 px-4 py-2.5 text-xs font-semibold">
          {toast}
        </div>
      )}

      {/* One-Click Presets */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {(Object.keys(RULE_PRESETS) as PresetName[]).map((name) => {
          const p = RULE_PRESETS[name];
          const active = presetName === name;
          return (
            <button
              key={name}
              onClick={() => applyPreset(name)}
              className={`text-left rounded-2xl border p-3.5 transition-colors cursor-pointer ${
                active
                  ? "bg-[#161616] text-white border-[#161616]"
                  : "bg-[var(--fn-surface)] border-[var(--fn-border)] hover:bg-[var(--fn-elevated)]"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold flex items-center gap-1.5">
                  <Zap className="h-3.5 w-3.5 text-[#F01E44] fill-[#F01E44]" /> {name}
                </span>
                <Badge variant={active ? "accent" : "neutral"} className="whitespace-nowrap shrink-0">{p.badge}</Badge>
              </div>
              <p className={`text-[11px] mt-1.5 leading-snug ${active ? "text-white/70" : "text-[var(--fn-muted)]"}`}>
                {p.description}
              </p>
            </button>
          );
        })}
      </div>

      <div className="grid xl:grid-cols-12 gap-5 items-start">
        {/* Left: All Rule Cards */}
        <div className="xl:col-span-8 space-y-4">
          {/* 1. Weight & Volume */}
          <Card className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold">1. Weight & Bag Volume Batching</h2>
                <p className="text-xs text-[var(--fn-muted)]">Hold parcels until bag reaches target kg or volume cap.</p>
              </div>
              <ToggleSwitch
                checked={rules.weightBatchingEnabled}
                onChange={(v) => update("weightBatchingEnabled", v)}
              />
            </div>
            <div className="grid sm:grid-cols-2 gap-4 text-xs">
              <div className="space-y-1.5">
                <div className="flex justify-between font-semibold">
                  <span>Max Weight per Rider</span>
                  <span>{rules.maxWeightKg} kg</span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={40}
                  value={rules.maxWeightKg}
                  onChange={(e) => update("maxWeightKg", Number(e.target.value))}
                  className="w-full fn-slider"
                />
              </div>
              <div className="space-y-1.5">
                <div className="flex justify-between font-semibold">
                  <span>Dispatch Fill Threshold</span>
                  <span>{rules.dispatchFillPercent}% ({((rules.maxWeightKg * rules.dispatchFillPercent) / 100).toFixed(1)} kg)</span>
                </div>
                <input
                  type="range"
                  min={60}
                  max={100}
                  value={rules.dispatchFillPercent}
                  onChange={(e) => update("dispatchFillPercent", Number(e.target.value))}
                  className="w-full fn-slider"
                />
              </div>
              <div className="flex items-center justify-between rounded-xl bg-[var(--fn-elevated)] p-3">
                <span className="font-semibold">Max Bags / Boxes Cap</span>
                <div className="flex items-center gap-2">
                  <Input
                    type="number"
                    className="h-8 w-16 text-center text-xs"
                    value={rules.maxBagsPerRider}
                    onChange={(e) => update("maxBagsPerRider", Number(e.target.value))}
                  />
                  <ToggleSwitch
                    checked={rules.maxBagsEnabled}
                    onChange={(v) => update("maxBagsEnabled", v)}
                  />
                </div>
              </div>
            </div>
          </Card>

          {/* 2. Order Count */}
          <Card className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold">2. Order-Count Batching</h2>
                <p className="text-xs text-[var(--fn-muted)]">Collect min/max concurrent orders per trip (e.g. 3–4 orders).</p>
              </div>
              <ToggleSwitch
                checked={rules.orderCountBatchingEnabled}
                onChange={(v) => update("orderCountBatchingEnabled", v)}
              />
            </div>
            <div className="grid sm:grid-cols-3 gap-3 text-xs">
              <div className="space-y-1">
                <label className="font-semibold">Min Orders to Release</label>
                <Input
                  type="number"
                  min={1}
                  max={10}
                  value={rules.minOrdersToDispatch}
                  onChange={(e) => update("minOrdersToDispatch", Number(e.target.value))}
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold">Max Orders per Rider</label>
                <Input
                  type="number"
                  min={1}
                  max={12}
                  value={rules.maxOrdersPerBatch}
                  onChange={(e) => update("maxOrdersPerBatch", Number(e.target.value))}
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold">Match Wait Window (min)</label>
                <Input
                  type="number"
                  min={0}
                  max={180}
                  value={rules.waitForMatchMinutes}
                  onChange={(e) => update("waitForMatchMinutes", Number(e.target.value))}
                />
              </div>
            </div>
          </Card>

          {/* 3. Idle / Wait-Time Auto-Release */}
          <Card className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold">3. Idle / Stale-Order Auto-Release (2–3 hrs)</h2>
                <p className="text-xs text-[var(--fn-muted)]">
                  Auto-dispatch held orders if no new order arrives before timeout.
                </p>
              </div>
              <ToggleSwitch
                checked={rules.idleAutoReleaseEnabled}
                onChange={(v) => update("idleAutoReleaseEnabled", v)}
              />
            </div>
            <div className="grid sm:grid-cols-2 gap-4 text-xs">
              <div className="space-y-1.5">
                <div className="flex justify-between font-semibold">
                  <span>Idle Wait Duration</span>
                  <span>{rules.idleWaitMinutes} min ({(rules.idleWaitMinutes / 60).toFixed(1)} hrs)</span>
                </div>
                <input
                  type="range"
                  min={15}
                  max={360}
                  step={15}
                  value={rules.idleWaitMinutes}
                  onChange={(e) => update("idleWaitMinutes", Number(e.target.value))}
                  className="w-full fn-slider"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold">Min Held Orders for Idle Release</label>
                <Input
                  type="number"
                  min={1}
                  max={6}
                  value={rules.idleMinOrders}
                  onChange={(e) => update("idleMinOrders", Number(e.target.value))}
                />
              </div>
              <div className="sm:col-span-2 flex items-center justify-between rounded-xl bg-[var(--fn-elevated)] p-3">
                <div>
                  <div className="font-semibold">Single-Order Max Hold Guard</div>
                  <div className="text-[11px] text-[var(--fn-muted)]">
                    Releases 1 lonely order after {rules.singleOrderMaxHoldMinutes} min
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Input
                    type="number"
                    className="h-8 w-20 text-center text-xs"
                    value={rules.singleOrderMaxHoldMinutes}
                    onChange={(e) => update("singleOrderMaxHoldMinutes", Number(e.target.value))}
                  />
                  <ToggleSwitch
                    checked={rules.singleOrderMaxHoldEnabled}
                    onChange={(v) => update("singleOrderMaxHoldEnabled", v)}
                  />
                </div>
              </div>
            </div>
          </Card>

          {/* 4. Nearby Interleave & SLA */}
          <div className="grid sm:grid-cols-2 gap-4">
            <Card className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold">4. Nearby Interleave</h2>
                <ToggleSwitch
                  checked={rules.nearbyDeliveryPriorityEnabled}
                  onChange={(v) => update("nearbyDeliveryPriorityEnabled", v)}
                />
              </div>
              <div className="space-y-1">
                <div className="flex justify-between font-semibold">
                  <span>Nearby Radius</span>
                  <span>{rules.nearbyDeliveryRadiusKm} km</span>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={5}
                  step={0.1}
                  value={rules.nearbyDeliveryRadiusKm}
                  onChange={(e) => update("nearbyDeliveryRadiusKm", Number(e.target.value))}
                  className="w-full fn-slider"
                />
              </div>
              <div className="space-y-1">
                <div className="flex justify-between font-semibold">
                  <span>Max Detour Time</span>
                  <span>{rules.maxDetourMinutes} min</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={20}
                  value={rules.maxDetourMinutes}
                  onChange={(e) => update("maxDetourMinutes", Number(e.target.value))}
                  className="w-full fn-slider"
                />
              </div>
            </Card>

            <Card className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold">5. SLA & High-Value</h2>
                <ToggleSwitch
                  checked={rules.slaUrgencyOverrideEnabled}
                  onChange={(v) => update("slaUrgencyOverrideEnabled", v)}
                />
              </div>
              <div className="space-y-1">
                <div className="flex justify-between font-semibold">
                  <span>SLA Buffer Override</span>
                  <span>{rules.slaUrgencyBufferMin} min</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={45}
                  value={rules.slaUrgencyBufferMin}
                  onChange={(e) => update("slaUrgencyBufferMin", Number(e.target.value))}
                  className="w-full fn-slider"
                />
              </div>
              <div className="flex items-center justify-between pt-1">
                <span>High-Value Solo Lock (₹{rules.highValueSoloThreshold})</span>
                <ToggleSwitch
                  checked={rules.highValueSoloLockEnabled}
                  onChange={(v) => update("highValueSoloLockEnabled", v)}
                />
              </div>
            </Card>
          </div>

          {/* 6. Routing & Security Toggles */}
          <Card className="space-y-3 text-xs">
            <h2 className="text-sm font-bold">6. Routing, Cargo & OTP Security Gates</h2>
            <div className="grid sm:grid-cols-2 gap-2.5">
              {[
                { key: "zoneCorridorEnabled", label: `Zone / Corridor Angle (${rules.corridorMaxAngleDeg}°)` },
                { key: "multiStoreConsolidationEnabled", label: "Multi-Store Consolidation" },
                { key: "fragileGuardEnabled", label: "Fragile / Delicate Stacking Guard" },
                { key: "tryAndBuyCapEnabled", label: `Try & Buy Concurrent Cap (${rules.maxTryAndBuyPerBatch})` },
                { key: "reverseReturnBundlingEnabled", label: "Reverse Return Pickup Bundling" },
                { key: "codCapEnabled", label: `COD Cash-in-Hand Cap (₹${rules.codCashInHandCap})` },
                { key: "pickupOtpRequired", label: "Pickup OTP Required (Progressive Lock)" },
                { key: "deliveryOtpRequired", label: "Delivery OTP Required" },
                { key: "pickupPhotoRequired", label: "Sealed-Bag Pickup Photo Proof" },
              ].map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between rounded-xl bg-[var(--fn-elevated)]/70 border border-[var(--fn-border)] px-3 py-2.5"
                >
                  <span className="font-medium">{item.label}</span>
                  <ToggleSwitch
                    checked={Boolean(rules[item.key as keyof DispatchRules])}
                    onChange={(v) =>
                      update(item.key as keyof DispatchRules, v as DispatchRules[keyof DispatchRules])
                    }
                  />
                </div>
              ))}
            </div>

            <div className="grid sm:grid-cols-2 gap-3 pt-2">
              <div className="space-y-1">
                <label className="font-semibold">OTP Max Wrong Attempts (Lockout)</label>
                <Input
                  type="number"
                  min={2}
                  max={10}
                  value={rules.otpMaxAttempts}
                  onChange={(e) => update("otpMaxAttempts", Number(e.target.value))}
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold">Audit Change Note (optional)</label>
                <Input
                  placeholder="e.g. Weekend peak adjustment"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>
            </div>
          </Card>

          {/* 7. Per-Vehicle Overrides */}
          <Card className="p-0 overflow-x-auto">
            <div className="px-4 py-3 border-b border-[var(--fn-border)] text-sm font-bold">
              Per-Vehicle Capacity Overrides
            </div>
            <table className="w-full text-xs text-left">
              <thead className="bg-[var(--fn-elevated)]/60 border-b border-[var(--fn-border)] text-[var(--fn-muted)] uppercase text-[11px]">
                <tr>
                  <th className="py-2.5 px-4">Vehicle</th>
                  <th className="py-2.5 px-4">Max Weight (kg)</th>
                  <th className="py-2.5 px-4">Max Orders</th>
                  <th className="py-2.5 px-4">Max Bags</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--fn-border)]">
                {(["EV_BIKE", "SCOOTER", "CARGO_BIKE", "VAN"] as const).map((veh) => (
                  <tr key={veh}>
                    <td className="py-2 px-4 font-bold">{veh.replace("_", " ")}</td>
                    <td className="py-2 px-4">
                      <Input
                        type="number"
                        className="h-8 w-24 text-xs"
                        value={rules.vehicleOverrides[veh].maxWeightKg}
                        onChange={(e) =>
                          update("vehicleOverrides", {
                            ...rules.vehicleOverrides,
                            [veh]: { ...rules.vehicleOverrides[veh], maxWeightKg: Number(e.target.value) },
                          })
                        }
                      />
                    </td>
                    <td className="py-2 px-4">
                      <Input
                        type="number"
                        className="h-8 w-24 text-xs"
                        value={rules.vehicleOverrides[veh].maxOrders}
                        onChange={(e) =>
                          update("vehicleOverrides", {
                            ...rules.vehicleOverrides,
                            [veh]: { ...rules.vehicleOverrides[veh], maxOrders: Number(e.target.value) },
                          })
                        }
                      />
                    </td>
                    <td className="py-2 px-4">
                      <Input
                        type="number"
                        className="h-8 w-24 text-xs"
                        value={rules.vehicleOverrides[veh].maxBags}
                        onChange={(e) =>
                          update("vehicleOverrides", {
                            ...rules.vehicleOverrides,
                            [veh]: { ...rules.vehicleOverrides[veh], maxBags: Number(e.target.value) },
                          })
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>

        {/* Right: Sticky Dry-Run Rule Simulator */}
        <div className="xl:col-span-4 xl:sticky xl:top-6 xl:self-start space-y-4">
          <Card className="space-y-4 border-[#171717]/25">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold">
                <FlaskConical className="h-4 w-4 text-[#171717]" />
                Dry-Run Rule Simulator
              </div>
              <Badge variant="accent">LIVE</Badge>
            </div>
            <p className="text-[11px] text-[var(--fn-muted)]">
              Test any hypothetical rider scenario against your unsaved toggle changes instantaneously.
            </p>

            {/* Quick scenario buttons */}
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: "6/10 kg wait", patch: { heldWeightKg: 6, heldOrderCount: 2, minutesSinceLastOrder: 30, nearbyDeliveryDistanceKm: 3.0 } },
                { label: "125m idle", patch: { heldWeightKg: 4, heldOrderCount: 2, minutesSinceLastOrder: 125, nearbyDeliveryDistanceKm: 3.0 } },
                { label: "Nearby 0.7 km", patch: { heldWeightKg: 3.5, heldOrderCount: 1, minutesSinceLastOrder: 20, nearbyDeliveryDistanceKm: 0.7, hasCandidatePickup: true } },
                { label: "SLA 10m left", patch: { minEtaMinutes: 10, heldOrderCount: 1, heldWeightKg: 2 } },
              ].map((sc) => (
                <button
                  key={sc.label}
                  onClick={() => setSim((p) => ({ ...p, ...sc.patch }))}
                  className="rounded-lg border border-[var(--fn-border)] bg-[var(--fn-elevated)] px-2.5 py-1 text-[11px] font-semibold hover:bg-[#F01E44]/15 hover:border-[#F01E44]/40 cursor-pointer"
                >
                  {sc.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="space-y-1">
                <label className="font-semibold">Held Weight (kg)</label>
                <Input type="number" step="0.5" className="h-8 text-xs" value={sim.heldWeightKg} onChange={(e) => setSim({ ...sim, heldWeightKg: Number(e.target.value) })} />
              </div>
              <div className="space-y-1">
                <label className="font-semibold">Held Orders</label>
                <Input type="number" className="h-8 text-xs" value={sim.heldOrderCount} onChange={(e) => setSim({ ...sim, heldOrderCount: Number(e.target.value) })} />
              </div>
              <div className="space-y-1">
                <label className="font-semibold">Idle Time (min)</label>
                <Input type="number" className="h-8 text-xs" value={sim.minutesSinceLastOrder} onChange={(e) => setSim({ ...sim, minutesSinceLastOrder: Number(e.target.value) })} />
              </div>
              <div className="space-y-1">
                <label className="font-semibold">Min ETA Left (m)</label>
                <Input type="number" className="h-8 text-xs" value={sim.minEtaMinutes} onChange={(e) => setSim({ ...sim, minEtaMinutes: Number(e.target.value) })} />
              </div>
              <div className="space-y-1">
                <label className="font-semibold">Nearby Drop (km)</label>
                <Input type="number" step="0.1" className="h-8 text-xs" value={sim.nearbyDeliveryDistanceKm} onChange={(e) => setSim({ ...sim, nearbyDeliveryDistanceKm: Number(e.target.value) })} />
              </div>
              <div className="space-y-1">
                <label className="font-semibold">New Pickup (kg)</label>
                <Input type="number" step="0.5" className="h-8 text-xs" value={sim.candidateWeightKg} onChange={(e) => setSim({ ...sim, candidateWeightKg: Number(e.target.value) })} />
              </div>
            </div>

            {simResult && (
              <div
                className={`rounded-2xl p-4 space-y-2 border ${
                  simResult.action === "GO_FOR_DELIVERY"
                    ? "bg-[#F01E44] text-white border-[#D4183B]"
                    : simResult.action === "DELIVER_NEARBY"
                      ? "bg-sky-600 text-white border-sky-700"
                      : "bg-[#161616] text-white border-[#161616]"
                }`}
              >
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider opacity-85">
                  <Zap className="h-3.5 w-3.5 fill-current" />
                  {simResult.action}
                </div>
                <div className="text-sm font-extrabold">{simResult.reasonCode.replace(/_/g, " ")}</div>
                <p className="text-xs leading-relaxed opacity-90">{simResult.explanation}</p>
                {simResult.recommendedStopOrder.length > 0 && (
                  <div className="text-[11px] pt-1 border-t border-current/20">
                    Stop Order: <strong>{simResult.recommendedStopOrder.join(" → ")}</strong>
                  </div>
                )}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
