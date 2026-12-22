"use client";

import React, { useEffect, useState } from "react";
import { Badge, Card } from "@/components/ui";
import { formatDateTime } from "@/lib/utils";
import type { DispatchDecisionLogRecord, RuleAuditLogRecord } from "@/lib/types";

export default function OpsAuditPage() {
  const [auditLogs, setAuditLogs] = useState<RuleAuditLogRecord[]>([]);
  const [decisionLogs, setDecisionLogs] = useState<DispatchDecisionLogRecord[]>([]);

  useEffect(() => {
    fetch("/api/ops/audit")
      .then((r) => r.json())
      .then((d) => {
        setAuditLogs(d.auditLogs ?? []);
        setDecisionLogs(d.decisionLogs ?? []);
      })
      .catch(() => null);
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Audit Log & Dispatch Explanations</h1>
        <p className="text-xs text-[var(--fn-muted)] mt-1">
          Full traceability for every rule change (old → new diff) and every automated dispatch engine decision.
        </p>
      </div>

      <Card className="space-y-3">
        <h2 className="text-sm font-bold">Rule Change History ({auditLogs.length})</h2>
        <div className="divide-y divide-[var(--fn-border)]">
          {auditLogs.map((log) => (
            <div key={log.id} className="py-3 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="font-bold">{log.actorName}</span>
                  <Badge variant="dark">{log.scope}</Badge>
                </div>
                <span className="text-[var(--fn-muted)]">{formatDateTime(log.createdAt)}</span>
              </div>
              {log.note && <div className="text-[var(--fn-muted)]">{log.note}</div>}
              {Object.keys(log.diffJson).length > 0 && (
                <pre className="rounded-xl bg-[var(--fn-elevated)] p-2.5 text-[11px] overflow-x-auto">
                  {JSON.stringify(log.diffJson, null, 2)}
                </pre>
              )}
            </div>
          ))}
        </div>
      </Card>

      <Card className="space-y-3">
        <h2 className="text-sm font-bold">Dispatch Engine Decision Log ({decisionLogs.length})</h2>
        <div className="divide-y divide-[var(--fn-border)]">
          {decisionLogs.map((d) => (
            <div key={d.id} className="py-3 space-y-1 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge
                    variant={
                      d.action === "GO_FOR_DELIVERY"
                        ? "accent"
                        : d.action === "DELIVER_NEARBY"
                          ? "info"
                          : "neutral"
                    }
                  >
                    {d.action}
                  </Badge>
                  <span className="font-bold">{d.reasonCode}</span>
                  {d.riderName && <span className="text-[var(--fn-muted)]">· {d.riderName}</span>}
                  {d.orderNumber && <span className="text-[var(--fn-muted)]">· #{d.orderNumber}</span>}
                </div>
                <span className="text-[var(--fn-muted)]">{formatDateTime(d.createdAt)}</span>
              </div>
              <p className="text-[var(--fn-ink)]/90">{d.explanation}</p>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
