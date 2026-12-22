"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, FileText, ShieldAlert, XCircle } from "lucide-react";
import { Badge, Button, Card, StatusBadge } from "@/components/ui";
import { formatInr } from "@/lib/utils";

interface StoreItem {
  id: string;
  companyName: string;
  legalName: string;
  storeName: string;
  storeCode: string;
  gstNumber: string;
  panNumber?: string | null;
  brandOwnership?: string | null;
  trademarkOrNocRef?: string | null;
  authorizedSignatoryName?: string | null;
  authorizedSignatoryRole?: string | null;
  tryAndBuyEnabled?: boolean;
  returnWindowDays?: number;
  category: string;
  addressLine1: string;
  city: string;
  state: string;
  pincode: string;
  bankName: string;
  bankAccountType?: string | null;
  bankAccountMasked: string;
  bankIfsc: string;
  approvalStatus: string;
  isOpen: boolean;
  orderCount: number;
  gmv: number;
  documents: Array<{ type: string; fileName: string }>;
}

export default function OpsStoresPage() {
  const [stores, setStores] = useState<StoreItem[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/ops/stores");
    if (res.ok) {
      const d = await res.json();
      setStores(d.stores ?? []);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function review(id: string, decision: "APPROVED" | "CHANGES_REQUESTED" | "SUSPENDED") {
    const res = await fetch(`/api/ops/stores/${id}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        decision,
        note: `Reviewed via Ops Portal: ${decision}`,
      }),
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok) {
      setMsg(`Store status updated to ${decision}.`);
      load();
    } else {
      setMsg(d.error ?? "Failed to update store status.");
    }
    setTimeout(() => setMsg(null), 4000);
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Retail Store Approvals</h1>
        <p className="text-xs text-[var(--fn-muted)] mt-1">
          Verify GSTIN, dispatch gate address, documents, and bank settlement before activating a brand store.
        </p>
      </div>

      {msg && (
        <div className="rounded-xl bg-[#161616] text-white border border-[#F01E44]/40 px-4 py-2 text-xs font-semibold">
          {msg}
        </div>
      )}

      <div className="space-y-4">
        {stores.map((s) => (
          <Card key={s.id} className="space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-bold">{s.storeName}</h2>
                  <StatusBadge status={s.approvalStatus} />
                  <Badge variant="neutral">{s.storeCode}</Badge>
                </div>
                <div className="text-xs text-[var(--fn-muted)] mt-0.5">
                  {s.legalName} · {s.category} · GSTIN: <span className="font-mono font-semibold text-[var(--fn-ink)]">{s.gstNumber}</span>
                  {s.panNumber && (
                    <> · PAN: <span className="font-mono font-semibold text-[var(--fn-ink)]">{s.panNumber}</span></>
                  )}
                </div>
                {(s.trademarkOrNocRef || s.authorizedSignatoryName) && (
                  <div className="text-[11px] text-[var(--fn-muted)] mt-0.5">
                    {s.brandOwnership === "AUTHORIZED_RESELLER" ? "Brand NOC" : "Trademark"}:{" "}
                    <strong className="text-[var(--fn-ink)]">{s.trademarkOrNocRef ?? "—"}</strong>
                    {s.authorizedSignatoryName && (
                      <> · Signatory: <strong className="text-[var(--fn-ink)]">{s.authorizedSignatoryName}</strong> ({s.authorizedSignatoryRole ?? "Authorized"})</>
                    )}
                    {" · "}Try & Buy: <strong className="text-[var(--fn-ink)]">{s.tryAndBuyEnabled === false ? "Off" : "On"}</strong>
                  </div>
                )}
              </div>
              <div className="text-right text-xs">
                <div className="font-bold text-sm">{formatInr(s.gmv)} GMV</div>
                <div className="text-[var(--fn-muted)]">{s.orderCount} orders</div>
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-3 text-xs rounded-xl bg-[var(--fn-container)] border border-[var(--fn-border)] p-3">
              <div>
                <div className="text-[var(--fn-muted)]">Store Location</div>
                <div className="font-medium mt-0.5">{s.addressLine1}, {s.city} – {s.pincode}</div>
              </div>
              <div>
                <div className="text-[var(--fn-muted)]">Settlement Bank</div>
                <div className="font-medium mt-0.5">
                  {s.bankName} ({s.bankAccountType ?? "CURRENT"}) · {s.bankAccountMasked} ({s.bankIfsc})
                </div>
              </div>
              <div>
                <div className="text-[var(--fn-muted)]">Documents</div>
                <div className="flex flex-wrap gap-1 mt-0.5">
                  {s.documents.map((d) => (
                    <Badge key={d.fileName} variant="neutral">
                      <FileText className="h-3 w-3" /> {d.fileName}
                    </Badge>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {s.approvalStatus !== "APPROVED" && (
                <Button size="sm" variant="accent" onClick={() => review(s.id, "APPROVED")}>
                  <CheckCircle2 className="h-3.5 w-3.5" /> Approve & Activate Store
                </Button>
              )}
              <Button size="sm" variant="secondary" onClick={() => review(s.id, "CHANGES_REQUESTED")}>
                <ShieldAlert className="h-3.5 w-3.5" /> Request Changes
              </Button>
              {s.approvalStatus === "APPROVED" && (
                <Button size="sm" variant="danger" onClick={() => review(s.id, "SUSPENDED")}>
                  <XCircle className="h-3.5 w-3.5" /> Suspend
                </Button>
              )}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
