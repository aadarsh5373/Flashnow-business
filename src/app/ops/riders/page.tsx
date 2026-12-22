"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Unlock, Send, UserCheck, XCircle } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui";

interface RiderOverrideData {
  riders: Array<{
    id: string;
    name: string;
    phone?: string;
    vehicleType: string;
    vehicleRegNo?: string | null;
    drivingLicenseNo?: string | null;
    panNumber?: string | null;
    aadhaarMasked?: string | null;
    kycStatus: string;
    zoneId: string;
    activeJobs: Array<{
      jobId: string;
      orderNumber: string;
      state: string;
      weightKg: number;
      customerLocationUnlocked: boolean;
      isLockedOut: boolean;
      pickupOtpAttempts: number;
    }>;
  }>;
  queuedJobs: Array<{
    jobId: string;
    orderNumber: string;
    storeName: string;
    weightKg: number;
  }>;
}

export default function OpsRidersOverridePage() {
  const [data, setData] = useState<RiderOverrideData | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/ops/fleet");
    if (res.ok) setData(await res.json());
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function act(jobId: string, action: "FORCE_DISPATCH" | "REASSIGN" | "UNLOCK_OTP", targetRiderId?: string) {
    const res = await fetch(`/api/ops/jobs/${jobId}/action`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, targetRiderId }),
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok) {
      setMsg(`Action ${action} applied to job ${jobId}.`);
      load();
    } else {
      setMsg(d.error ?? `Failed to apply action ${action}.`);
    }
    setTimeout(() => setMsg(null), 4000);
  }

  async function reviewKyc(riderId: string, decision: "VERIFIED" | "REJECTED") {
    const res = await fetch(`/api/ops/riders/${riderId}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision, note: `Reviewed via Ops Portal: ${decision}` }),
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok) {
      setMsg(`Rider KYC updated to ${decision}.`);
      load();
    } else {
      setMsg(d.error ?? "Failed to update rider KYC.");
    }
    setTimeout(() => setMsg(null), 4000);
  }

  if (!data) return <div className="text-sm text-[var(--fn-muted)]">Loading riders...</div>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Rider Management & Manual Overrides</h1>
        <p className="text-xs text-[var(--fn-muted)] mt-1">
          Force-dispatch held batches, manually reassign queued pickups, or unlock brute-force OTP lockouts.
        </p>
      </div>

      {msg && (
        <div className="rounded-xl bg-[#161616] text-white border border-[#F01E44]/40 px-4 py-2 text-xs font-semibold">
          {msg}
        </div>
      )}

      {data.queuedJobs.length > 0 && (
        <Card className="space-y-3">
          <div className="text-sm font-bold">Assign Unqueued Ready Pickups</div>
          {data.queuedJobs.map((q) => (
            <div key={q.jobId} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--fn-border)] bg-[var(--fn-container)] p-3 text-xs">
              <div>
                <strong>#{q.orderNumber}</strong> · {q.storeName} ({q.weightKg} kg)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {data.riders.map((r) => (
                  <Button key={r.id} size="sm" variant="secondary" onClick={() => act(q.jobId, "REASSIGN", r.id)}>
                    <UserCheck className="h-3.5 w-3.5" /> Assign to {r.name.split(" ")[0]}
                  </Button>
                ))}
              </div>
            </div>
          ))}
        </Card>
      )}

      <div className="space-y-4">
        {data.riders.map((rider) => (
          <Card key={rider.id} className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="text-base font-bold">{rider.name}</div>
                  <Badge variant={rider.kycStatus === "VERIFIED" ? "success" : rider.kycStatus === "REJECTED" ? "danger" : "warn"}>
                    KYC {rider.kycStatus}
                  </Badge>
                </div>
                <div className="text-xs text-[var(--fn-muted)]">
                  {rider.vehicleType.replace("_", " ")} · {rider.zoneId}
                  {rider.phone ? ` · ${rider.phone}` : ""}
                  {rider.panNumber ? ` · PAN ${rider.panNumber}` : ""}
                  {rider.aadhaarMasked ? ` · Aadhaar ${rider.aadhaarMasked}` : ""}
                  {rider.drivingLicenseNo ? ` · DL ${rider.drivingLicenseNo}` : ""}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {rider.kycStatus !== "VERIFIED" && (
                  <Button size="sm" variant="accent" onClick={() => reviewKyc(rider.id, "VERIFIED")}>
                    <CheckCircle2 className="h-3.5 w-3.5" /> Approve KYC
                  </Button>
                )}
                {rider.kycStatus !== "REJECTED" && (
                  <Button size="sm" variant="secondary" onClick={() => reviewKyc(rider.id, "REJECTED")}>
                    <XCircle className="h-3.5 w-3.5" /> Reject KYC
                  </Button>
                )}
                <Badge variant="neutral">{rider.activeJobs.length} active job(s)</Badge>
              </div>
            </div>
            <div className="space-y-2">
              {rider.activeJobs.length === 0 ? (
                <div className="text-xs text-[var(--fn-muted)]">No active jobs assigned.</div>
              ) : (
                rider.activeJobs.map((job) => (
                  <div
                    key={job.jobId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--fn-border)] bg-[var(--fn-container)] p-3 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <strong>#{job.orderNumber}</strong>
                      <Badge variant={job.isLockedOut ? "danger" : "info"}>{job.state}</Badge>
                      <span className="text-[var(--fn-muted)]">{job.weightKg} kg · OTP tries: {job.pickupOtpAttempts}</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant="accent" onClick={() => act(job.jobId, "FORCE_DISPATCH")}>
                        <Send className="h-3 w-3" /> Force Dispatch
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => act(job.jobId, "UNLOCK_OTP")}>
                        <Unlock className="h-3 w-3" /> Unlock OTP
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
