"use client";

import React, { useEffect, useState } from "react";
import { LifeBuoy, Plus } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui";
import { formatDateTime } from "@/lib/utils";
import type { SupportTicketCategory, SupportTicketPriority, SupportTicketRecord } from "@/lib/types";

export default function OpsSupportPage() {
  const [tickets, setTickets] = useState<SupportTicketRecord[]>([]);
  const [showNew, setShowNew] = useState(false);
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [orderNumber, setOrderNumber] = useState("");
  const [category, setCategory] = useState<SupportTicketCategory>("RETURN_DISPUTE");
  const [priority, setPriority] = useState<SupportTicketPriority>("MEDIUM");

  async function load() {
    const res = await fetch("/api/ops/support");
    if (res.ok) {
      const data = await res.json();
      setTickets(data.tickets ?? []);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function createTicket(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/ops/support", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subject,
        description,
        orderNumber: orderNumber || undefined,
        category,
        priority,
      }),
    });
    if (res.ok) {
      setSubject("");
      setDescription("");
      setOrderNumber("");
      setShowNew(false);
      await load();
    }
  }

  async function updateStatus(id: string, status: SupportTicketRecord["status"]) {
    const resolution =
      status === "RESOLVED"
        ? window.prompt("Resolution note (optional):") ?? undefined
        : undefined;
    const res = await fetch("/api/ops/support", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status, resolution }),
    });
    if (res.ok) await load();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Support & Disputes</h1>
          <p className="text-xs text-[var(--fn-muted)] mt-0.5">
            Track damaged try-on items, missing OTPs, delayed riders, and store payout disputes.
          </p>
        </div>
        <Button variant="primary" size="sm" onClick={() => setShowNew((v) => !v)}>
          <Plus className="h-3.5 w-3.5" /> New Ticket
        </Button>
      </div>

      {showNew && (
        <Card className="p-4">
          <form onSubmit={createTicket} className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                required
                placeholder="Subject (e.g. Damaged collar on try-on)"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="h-9 rounded-xl border border-[var(--fn-border)] bg-[var(--fn-container)] px-3 text-xs"
              />
              <input
                placeholder="Order # (optional, e.g. FN-1048)"
                value={orderNumber}
                onChange={(e) => setOrderNumber(e.target.value)}
                className="h-9 rounded-xl border border-[var(--fn-border)] bg-[var(--fn-container)] px-3 text-xs"
              />
              <div className="flex gap-2">
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as SupportTicketCategory)}
                  className="flex-1 h-9 rounded-xl border border-[var(--fn-border)] bg-[var(--fn-container)] px-2 text-xs"
                >
                  <option value="RETURN_DISPUTE">Return Dispute</option>
                  <option value="DAMAGED_ITEM">Damaged Item</option>
                  <option value="MISSING_OTP">Missing OTP</option>
                  <option value="DELAYED_RIDER">Delayed Rider</option>
                  <option value="PAYOUT">Payout</option>
                  <option value="OTHER">Other</option>
                </select>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as SupportTicketPriority)}
                  className="h-9 rounded-xl border border-[var(--fn-border)] bg-[var(--fn-container)] px-2 text-xs"
                >
                  <option value="LOW">Low</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HIGH">High</option>
                  <option value="URGENT">Urgent</option>
                </select>
              </div>
            </div>
            <textarea
              required
              rows={2}
              placeholder="Describe the issue and expected action..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-[var(--fn-border)] bg-[var(--fn-container)] p-3 text-xs"
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={() => setShowNew(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm">
                Create Ticket
              </Button>
            </div>
          </form>
        </Card>
      )}

      <Card className="p-0 overflow-x-auto">
        <div className="px-4 py-3 border-b border-[var(--fn-border)] flex items-center gap-2 text-sm font-bold">
          <LifeBuoy className="h-4 w-4" /> Dispute Queue ({tickets.length})
        </div>
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[var(--fn-border)] bg-[var(--fn-elevated)]/60 text-[var(--fn-muted)] uppercase text-[11px]">
            <tr>
              <th className="py-3 px-4">Ticket / Order</th>
              <th className="py-3 px-4">Subject</th>
              <th className="py-3 px-4">Category</th>
              <th className="py-3 px-4">Priority</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--fn-border)]">
            {tickets.map((t) => (
              <tr key={t.id} className="hover:bg-[var(--fn-elevated)]/40">
                <td className="py-3 px-4">
                  <div className="font-mono font-semibold">{t.ticketNumber}</div>
                  <div className="text-[10px] text-[var(--fn-muted)]">
                    {t.orderNumber ? `#${t.orderNumber}` : "General"} · {formatDateTime(t.createdAt)}
                  </div>
                </td>
                <td className="py-3 px-4 max-w-xs">
                  <div className="font-semibold">{t.subject}</div>
                  <div className="text-[11px] text-[var(--fn-muted)] line-clamp-2">{t.description}</div>
                  {t.resolution && (
                    <div className="text-[10px] text-emerald-700 mt-0.5">Resolution: {t.resolution}</div>
                  )}
                </td>
                <td className="py-3 px-4">{t.category.replace(/_/g, " ")}</td>
                <td className="py-3 px-4">
                  <Badge variant={t.priority === "URGENT" || t.priority === "HIGH" ? "warn" : "neutral"}>
                    {t.priority}
                  </Badge>
                </td>
                <td className="py-3 px-4">
                  <Badge variant={t.status === "RESOLVED" || t.status === "CLOSED" ? "success" : "accent"}>
                    {t.status}
                  </Badge>
                </td>
                <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                  {t.status === "OPEN" && (
                    <Button size="sm" variant="secondary" onClick={() => updateStatus(t.id, "IN_PROGRESS")}>
                      Start
                    </Button>
                  )}
                  {(t.status === "OPEN" || t.status === "IN_PROGRESS") && (
                    <Button size="sm" variant="primary" onClick={() => updateStatus(t.id, "RESOLVED")}>
                      Resolve
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
