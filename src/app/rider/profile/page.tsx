"use client";

import React, { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { Badge, Card } from "@/components/ui";

export default function RiderProfilePage() {
  const [rider, setRider] = useState<{
    name: string;
    email: string;
    phone: string;
    vehicleType: string;
    vehicleRegNo?: string;
    zoneId: string;
    kycStatus: string;
  } | null>(null);

  useEffect(() => {
    fetch("/api/rider/active")
      .then((r) => r.json())
      .then((d) => setRider(d.rider))
      .catch(() => null);
  }, []);

  if (!rider) return <div className="text-xs text-[var(--fn-muted)]">Loading profile...</div>;

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-bold">Rider Profile & KYC</h1>
      <Card className="space-y-3 text-xs">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-base font-bold">{rider.name}</div>
            <div className="text-[var(--fn-muted)]">{rider.email}</div>
          </div>
          <Badge variant="success">
            <ShieldCheck className="h-3 w-3" /> {rider.kycStatus}
          </Badge>
        </div>
        <div className="grid grid-cols-2 gap-3 pt-3 border-t border-[var(--fn-border)]">
          <div>
            <div className="text-[var(--fn-muted)]">Phone</div>
            <div className="font-semibold mt-0.5">{rider.phone}</div>
          </div>
          <div>
            <div className="text-[var(--fn-muted)]">Zone</div>
            <div className="font-semibold mt-0.5">{rider.zoneId}</div>
          </div>
          <div>
            <div className="text-[var(--fn-muted)]">Vehicle</div>
            <div className="font-semibold mt-0.5">{rider.vehicleType.replace("_", " ")}</div>
          </div>
          <div>
            <div className="text-[var(--fn-muted)]">Reg No.</div>
            <div className="font-semibold mt-0.5">{rider.vehicleRegNo ?? "—"}</div>
          </div>
        </div>
      </Card>
    </div>
  );
}
