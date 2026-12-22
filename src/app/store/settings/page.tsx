"use client";

import React, { useEffect, useState } from "react";
import { Save, UserPlus } from "lucide-react";
import { allowDigitsOnlyKeyDown, EMAIL_REGEX, INDIAN_MOBILE_REGEX, onlyDigits } from "@/lib/validation";
import { Badge, Button, Card, Input, ToggleSwitch } from "@/components/ui";

export default function StoreSettingsPage() {
  const [store, setStore] = useState<{
    storeName: string;
    isOpen: boolean;
    openTime: string;
    closeTime: string;
    avgPrepMinutes: number;
    pickupInstructions: string;
    bankAccountMasked: string;
    bankName: string;
  } | null>(null);
  const [members, setMembers] = useState<Array<{ id: string; name: string; email: string; companyRole: string }>>([]);
  const [invite, setInvite] = useState({ name: "", email: "", phone: "", companyRole: "DISPATCH_STAFF" });
  const [msg, setMsg] = useState<string | null>(null);

  async function load() {
    const res = await fetch("/api/store/settings");
    const d = await res.json();
    if (res.ok) {
      setStore(d.store);
      setMembers(d.members ?? []);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function save(patch: Record<string, unknown>): Promise<boolean> {
    const res = await fetch("/api/store/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    const d = await res.json().catch(() => ({}));
    setMsg(res.ok ? "Settings saved live." : d.error ?? "Failed to save");
    if (res.ok) load();
    return res.ok;
  }

  if (!store) return <div className="text-sm text-[var(--fn-muted)]">Loading settings...</div>;

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Store Settings & Team</h1>
        <p className="text-xs text-[var(--fn-muted)] mt-0.5">
          Control emergency store pause, operating hours, pickup instructions, and staff roles.
        </p>
      </div>

      {msg && (
        <div className="rounded-xl bg-[#F01E44]/10 border border-[#F01E44]/35 px-4 py-2 text-xs font-semibold">
          {msg}
        </div>
      )}

      <Card className="flex items-center justify-between">
        <div>
          <div className="text-sm font-bold">Accepting Live Orders ({store.isOpen ? "OPEN" : "PAUSED"})</div>
          <div className="text-xs text-[var(--fn-muted)]">
            Pause immediately stops new orders from routing to this store during stocktakes or emergencies.
          </div>
        </div>
        <ToggleSwitch
          checked={store.isOpen}
          onChange={(next) => save({ isOpen: next })}
          label="Toggle store open"
        />
      </Card>

      <Card className="space-y-4">
        <div className="text-sm font-bold">Hours & Dispatch Gate</div>
        <div className="grid sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-semibold">Open Time</label>
            <Input
              value={store.openTime}
              onChange={(e) => setStore({ ...store, openTime: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold">Close Time</label>
            <Input
              value={store.closeTime}
              onChange={(e) => setStore({ ...store, closeTime: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold">Avg Prep (mins)</label>
            <Input
              type="number"
              min={3}
              max={90}
              value={store.avgPrepMinutes}
              onChange={(e) => setStore({ ...store, avgPrepMinutes: Number(e.target.value) })}
            />
          </div>
        </div>
        <div className="space-y-1">
          <label className="text-xs font-semibold">Pickup Gate Instructions (shown to riders)</label>
          <Input
            value={store.pickupInstructions ?? ""}
            onChange={(e) => setStore({ ...store, pickupInstructions: e.target.value })}
          />
        </div>
        <div className="flex items-center justify-between pt-2">
          <div className="text-xs text-[var(--fn-muted)]">
            Settlement Bank: <strong>{store.bankName}</strong> ({store.bankAccountMasked})
          </div>
          <Button
            size="sm"
            onClick={() =>
              save({
                openTime: store.openTime,
                closeTime: store.closeTime,
                avgPrepMinutes: store.avgPrepMinutes,
                pickupInstructions: store.pickupInstructions,
              })
            }
          >
            <Save className="h-3.5 w-3.5" /> Save Changes
          </Button>
        </div>
      </Card>

      <Card className="space-y-4">
        <div className="text-sm font-bold">Store Team Members</div>
        <div className="divide-y divide-[var(--fn-border)]">
          {members.map((m) => (
            <div key={m.id} className="flex items-center justify-between py-2.5 text-xs">
              <div>
                <div className="font-semibold">{m.name}</div>
                <div className="text-[var(--fn-muted)]">{m.email}</div>
              </div>
              <Badge variant="neutral">{m.companyRole}</Badge>
            </div>
          ))}
        </div>

        <div className="pt-3 border-t border-[var(--fn-border)] grid sm:grid-cols-5 gap-2">
          <Input
            placeholder="Full name"
            value={invite.name}
            onChange={(e) => setInvite({ ...invite, name: e.target.value })}
          />
          <Input
            type="email"
            placeholder="staff@store.in"
            value={invite.email}
            onChange={(e) => setInvite({ ...invite, email: e.target.value })}
          />
          <Input
            type="tel"
            inputMode="numeric"
            maxLength={10}
            onKeyDown={allowDigitsOnlyKeyDown}
            placeholder="10-digit phone"
            value={invite.phone}
            onChange={(e) => setInvite({ ...invite, phone: onlyDigits(e.target.value, 10) })}
          />
          <select
            value={invite.companyRole}
            onChange={(e) => setInvite({ ...invite, companyRole: e.target.value })}
            className="h-10 rounded-xl border border-[var(--fn-border)] bg-[var(--fn-surface)] px-2 text-xs"
          >
            <option value="DISPATCH_STAFF">Dispatch Staff</option>
            <option value="STORE_MANAGER">Store Manager</option>
            <option value="ACCOUNTS">Accounts</option>
          </select>
          <Button
            size="sm"
            className="h-10"
            onClick={async () => {
              if (invite.name.trim().length < 2) {
                setMsg("Enter staff member's full name (min 2 chars).");
                return;
              }
              if (!EMAIL_REGEX.test(invite.email.trim())) {
                setMsg("Enter a valid email address.");
                return;
              }
              if (invite.phone && !INDIAN_MOBILE_REGEX.test(invite.phone)) {
                setMsg("Enter a valid 10-digit Indian mobile number.");
                return;
              }
              const ok = await save({
                inviteMember: {
                  ...invite,
                  name: invite.name.trim(),
                  email: invite.email.trim(),
                  phone: invite.phone || undefined,
                },
              });
              if (ok) {
                setInvite({ name: "", email: "", phone: "", companyRole: "DISPATCH_STAFF" });
              }
            }}
          >
            <UserPlus className="h-3.5 w-3.5" /> Invite
          </Button>
        </div>
      </Card>
    </div>
  );
}
