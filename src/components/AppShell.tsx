"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Bike,
  FileText,
  History,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Moon,
  Package,
  Radio,
  Receipt,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Store,
  Sun,
  User,
} from "lucide-react";
import { BrandMark, Badge } from "./ui";
import { cn } from "@/lib/utils";

type Workspace = "store" | "rider" | "ops";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_BY_WORKSPACE: Record<Workspace, NavItem[]> = {
  store: [
    { href: "/store", label: "Overview", icon: LayoutDashboard },
    { href: "/store/orders", label: "Live Orders & OTP", icon: Package },
    { href: "/store/items-sold", label: "Items Sold", icon: BarChart3 },
    { href: "/store/bills", label: "GST Bills & Payouts", icon: Receipt },
    { href: "/store/settings", label: "Store Settings", icon: Settings },
  ],
  rider: [
    { href: "/rider", label: "Active Shift", icon: Bike },
    { href: "/rider/history", label: "Earnings & Trips", icon: History },
    { href: "/rider/profile", label: "Profile & KYC", icon: User },
  ],
  ops: [
    { href: "/ops", label: "Live Fleet", icon: Radio },
    { href: "/ops/rules", label: "Dispatch Rules", icon: SlidersHorizontal },
    { href: "/ops/stores", label: "Store Approvals", icon: Store },
    { href: "/ops/riders", label: "Rider Overrides", icon: Bike },
    { href: "/ops/finance", label: "Finance & GSTR-8", icon: Receipt },
    { href: "/ops/support", label: "Support & Disputes", icon: LifeBuoy },
    { href: "/ops/audit", label: "Audit & Logs", icon: FileText },
  ],
};

const WORKSPACE_LABEL: Record<Workspace, { title: string; badge: string }> = {
  store: { title: "Store Portal", badge: "RETAIL BRAND" },
  rider: { title: "Rider App", badge: "DELIVERY PARTNER" },
  ops: { title: "Team Operations", badge: "CONTROL CENTER" },
};

export function AppShell({
  workspace,
  userName,
  userSub,
  children,
}: {
  workspace: Workspace;
  userName?: string;
  userSub?: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const saved = typeof window !== "undefined" ? localStorage.getItem("fn_theme") : null;
    if (saved === "dark") {
      document.documentElement.classList.add("dark");
      setDark(true);
    }
  }, []);

  function toggleTheme() {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("fn_theme", next ? "dark" : "light");
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const navItems = NAV_BY_WORKSPACE[workspace];
  const meta = WORKSPACE_LABEL[workspace];

  if (workspace === "rider") {
    return (
      <div className="min-h-screen bg-[var(--fn-outer)] flex justify-center">
        <div className="w-full max-w-md min-h-screen bg-[var(--fn-container)] border-x border-[var(--fn-border)] flex flex-col relative pb-20">
          <header className="sticky top-0 z-30 flex items-center justify-between px-4 py-3 bg-[var(--fn-container)]/95 backdrop-blur border-b border-[var(--fn-border)] no-print">
            <BrandMark subtitle={userSub ?? meta.title} />
            <div className="flex items-center gap-1.5">
              <button
                onClick={toggleTheme}
                className="p-2 rounded-lg text-[var(--fn-muted)] hover:bg-[var(--fn-elevated)] cursor-pointer"
                aria-label="Toggle theme"
              >
                {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
              <button
                onClick={handleLogout}
                className="p-2 rounded-lg text-[var(--fn-muted)] hover:bg-[var(--fn-elevated)] cursor-pointer"
                aria-label="Logout"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </header>

          <main className="flex-1 p-4 space-y-4">{children}</main>

          <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md z-30 bg-[var(--fn-surface)] border-t border-[var(--fn-border)] px-3 py-2 flex items-center justify-around no-print">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex flex-col items-center gap-1 rounded-xl px-4 py-1.5 text-[11px] font-semibold transition-colors",
                    active
                      ? "bg-[#161616] text-white dark:bg-[#F01E44] dark:text-white"
                      : "text-[var(--fn-muted)] hover:text-[var(--fn-ink)]"
                  )}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--fn-outer)] p-0 md:p-3 lg:p-4">
      <div className="mx-auto max-w-[1440px] min-h-[calc(100vh-2rem)] rounded-none md:rounded-3xl bg-[var(--fn-container)] border border-[var(--fn-border)] flex flex-col md:flex-row shadow-sm">
        {/* Sidebar */}
        <aside className="w-full md:w-64 md:sticky md:top-4 md:self-start md:h-[calc(100vh-2rem)] md:overflow-y-auto shrink-0 border-b md:border-b-0 md:border-r border-[var(--fn-border)] bg-[var(--fn-surface)] md:rounded-l-3xl flex flex-col justify-between p-4 no-print">
          <div className="space-y-6">
            <div className="flex items-center justify-between md:block space-y-2">
              <BrandMark subtitle={meta.title} />
              <Badge variant={workspace === "ops" ? "dark" : "accent"} className="mt-1">
                {workspace === "ops" && <ShieldCheck className="h-3 w-3" />}
                {meta.badge}
              </Badge>
            </div>

            <nav className="flex md:flex-col gap-1 overflow-x-auto md:overflow-visible pb-1 md:pb-0">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === `/${workspace}`
                    ? pathname === item.href
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "flex items-center gap-2.5 whitespace-nowrap rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                      active
                        ? "bg-[#161616] text-white dark:bg-[#F01E44] dark:text-white"
                        : "text-[var(--fn-muted)] hover:bg-[var(--fn-elevated)] hover:text-[var(--fn-ink)]"
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="hidden md:flex flex-col gap-3 pt-4 border-t border-[var(--fn-border)] mt-6">
            <div className="px-2">
              <div className="text-xs font-semibold text-[var(--fn-ink)] truncate">
                {userName ?? "FlashNow User"}
              </div>
              <div className="text-[11px] text-[var(--fn-muted)] truncate">
                {userSub ?? meta.title}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={toggleTheme}
                className="flex-1 flex items-center justify-center gap-1.5 h-9 rounded-xl border border-[var(--fn-border)] bg-[var(--fn-container)] text-xs font-medium text-[var(--fn-ink)] hover:bg-[var(--fn-elevated)] cursor-pointer"
              >
                {dark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                {dark ? "Light" : "Dark"}
              </button>
              <button
                onClick={handleLogout}
                className="flex-1 flex items-center justify-center gap-1.5 h-9 rounded-xl border border-[var(--fn-border)] bg-[var(--fn-container)] text-xs font-medium text-[var(--fn-muted)] hover:bg-rose-500/10 hover:text-rose-600 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 min-w-0 p-4 md:p-6 lg:p-7 overflow-x-clip">{children}</main>
      </div>
    </div>
  );
}
