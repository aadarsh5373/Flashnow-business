"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Bike, Lock, ShieldCheck, Store } from "lucide-react";
import { Badge, BrandMark, Button, Card, Input } from "@/components/ui";

const DEMO_ACCOUNTS = [
  {
    label: "Team Operations",
    email: "ops@flashnow.in",
    sub: "Live fleet, rule toggles & approvals",
    icon: ShieldCheck,
    badge: "TEAM_OPS",
  },
  {
    label: "Store Manager",
    email: "store@kalastudios.in",
    sub: "Kala Studios · Orders, OTP & GST bills",
    icon: Store,
    badge: "STORE_OWNER",
  },
  {
    label: "Rider (6/10 kg Batch)",
    email: "arjun@rider.flashnow.in",
    sub: "Arjun Nair · EV Bike + Locked Pickup OTP",
    icon: Bike,
    badge: "RIDER",
  },
  {
    label: "Rider (Idle 128m)",
    email: "priya@rider.flashnow.in",
    sub: "Priya Verma · Auto-release triggered",
    icon: Bike,
    badge: "RIDER",
  },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("ops@flashnow.in");
  const [password, setPassword] = useState("flashnow123");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submitLogin(loginEmail: string, loginPassword: string) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Login failed");
        setLoading(false);
        return;
      }
      router.push(data.redirectTo || "/");
      router.refresh();
    } catch {
      setError("Network error while signing in");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[var(--fn-outer)] flex items-center justify-center p-4">
      <div className="w-full max-w-5xl grid md:grid-cols-12 rounded-3xl overflow-hidden border border-[var(--fn-border)] bg-[var(--fn-container)] shadow-sm">
        {/* Left editorial hero */}
        <div className="md:col-span-6 p-8 lg:p-10 bg-[#161616] text-white flex flex-col justify-between gap-10">
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <img
                src="/flashnow-logo.png"
                alt="FlashNow Logo"
                className="h-11 w-11 rounded-xl object-cover ring-1 ring-white/15 shrink-0"
              />
              <div>
                <div className="text-base font-bold tracking-tight">FlashNow Business</div>
                <div className="text-[11px] text-white/60">Unified Operations & Fulfillment Suite</div>
              </div>
            </div>

            <div className="space-y-3">
              <Badge variant="accent">ONE LOGIN · THREE WORKSPACES</Badge>
              <h1 className="text-3xl lg:text-4xl font-bold tracking-tight leading-tight">
                Fulfill faster. Batch smarter. Zero guesswork.
              </h1>
              <p className="text-sm text-white/70 leading-relaxed">
                Server-verified role routing connects retail partner stores, mobile-first riders
                with progressive Pickup OTP location reveal, and Team Operations with live
                zero-deploy dispatch rule switches.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs text-white/60">
              <Lock className="h-3.5 w-3.5 text-[#F01E44]" />
              <span>Customer address & coordinates stay server-locked until Pickup OTP succeeds</span>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/10 text-[11px]">
              <div>
                <div className="text-[#F01E44] font-bold text-base">10 kg</div>
                <div className="text-white/60">Dynamic cap</div>
              </div>
              <div>
                <div className="text-[#F01E44] font-bold text-base">2h–3h</div>
                <div className="text-white/60">Idle auto-release</div>
              </div>
              <div>
                <div className="text-[#F01E44] font-bold text-base">GST</div>
                <div className="text-white/60">Auto invoices</div>
              </div>
            </div>
          </div>
        </div>

        {/* Right login form */}
        <div className="md:col-span-6 p-7 lg:p-10 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <div className="md:hidden">
              <BrandMark subtitle="Unified Login" />
            </div>
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-[var(--fn-ink)]">Sign in</h2>
              <p className="text-sm text-[var(--fn-muted)] mt-1">
                Enter your FlashNow Business credentials to open your role workspace.
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitLogin(email, password);
              }}
              className="space-y-4"
            >
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[var(--fn-ink)]">Work email</label>
                <Input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.in"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[var(--fn-ink)]">Password</label>
                <Input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                />
              </div>

              {error && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300">
                  {error}
                </div>
              )}

              <Button type="submit" disabled={loading} className="w-full" size="lg">
                {loading ? "Signing in..." : "Continue to workspace"}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>

            {/* Demo Quick-Fill */}
            <div className="space-y-2.5 pt-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--fn-muted)]">
                  Seeded Demo Accounts (pw: flashnow123)
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {DEMO_ACCOUNTS.map((acc) => {
                  const Icon = acc.icon;
                  return (
                    <button
                      key={acc.email}
                      type="button"
                      onClick={() => {
                        setEmail(acc.email);
                        setPassword("flashnow123");
                        submitLogin(acc.email, "flashnow123");
                      }}
                      className="text-left rounded-xl border border-[var(--fn-border)] bg-[var(--fn-surface)] p-2.5 hover:border-[#171717] hover:bg-[var(--fn-elevated)] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--fn-ink)]">
                          <Icon className="h-3.5 w-3.5" />
                          {acc.label}
                        </span>
                      </div>
                      <div className="text-[11px] text-[var(--fn-muted)] mt-0.5 leading-snug">
                        {acc.sub}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <Card className="p-3.5 bg-[var(--fn-elevated)] border-dashed flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-[var(--fn-ink)]">New partner?</div>
              <div className="text-[11px] text-[var(--fn-muted)]">
                Complete GST/PAN store onboarding or Rider KYC verification.
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Link
                href="/onboarding/rider"
                className="inline-flex items-center gap-1 rounded-xl border border-[var(--fn-border)] bg-[var(--fn-surface)] px-3 py-2 text-xs font-bold text-[var(--fn-ink)] hover:bg-[var(--fn-container)]"
              >
                Rider KYC
              </Link>
              <Link
                href="/onboarding/store"
                className="inline-flex items-center gap-1 rounded-xl bg-[#F01E44] px-3 py-2 text-xs font-bold text-white hover:bg-[#D4183B]"
              >
                Onboard Store
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
