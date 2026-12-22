"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Clock, ShieldAlert, CheckCircle2 } from "lucide-react";
import { Badge, BrandMark, Button, Card } from "@/components/ui";

export default function OnboardingPendingPage() {
  const [info, setInfo] = useState<{
    storeName?: string;
    approvalStatus?: string;
    reviewNote?: string | null;
  } | null>(null);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => setInfo(d.store))
      .catch(() => null);
  }, []);

  const isApproved = info?.approvalStatus === "APPROVED";

  return (
    <div className="min-h-screen bg-[var(--fn-outer)] flex items-center justify-center p-4">
      <Card className="w-full max-w-lg p-8 space-y-6 text-center">
        <div className="flex justify-center">
          <BrandMark subtitle="Verification Gate" />
        </div>
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F01E44]/12 text-[#F01E44]">
          {isApproved ? (
            <CheckCircle2 className="h-7 w-7 text-emerald-700" />
          ) : info?.approvalStatus === "CHANGES_REQUESTED" ? (
            <ShieldAlert className="h-7 w-7 text-amber-700" />
          ) : (
            <Clock className="h-7 w-7" />
          )}
        </div>
        <div className="space-y-2">
          <Badge variant={isApproved ? "success" : "warn"}>
            {info?.approvalStatus ?? "PENDING_VERIFICATION"}
          </Badge>
          <h1 className="text-2xl font-bold text-[var(--fn-ink)]">
            {isApproved ? "Your store is live!" : "Under Team Operations Review"}
          </h1>
          <p className="text-sm text-[var(--fn-muted)]">
            {info?.storeName ?? "Your retail store application"} has been received. Team Operations
            verifies GSTIN, storefront dispatch gate coordinates, and bank settlement details before
            enabling live order routing.
          </p>
          {info?.reviewNote && (
            <div className="rounded-xl border border-[var(--fn-border)] bg-[var(--fn-elevated)] p-3 text-xs text-left">
              <strong>Reviewer note:</strong> {info.reviewNote}
            </div>
          )}
        </div>
        <div className="flex items-center justify-center gap-3">
          {isApproved ? (
            <Link href="/store">
              <Button variant="accent">Enter Store Portal</Button>
            </Link>
          ) : (
            <Link href="/login">
              <Button variant="secondary">Back to Sign In</Button>
            </Link>
          )}
        </div>
      </Card>
    </div>
  );
}
