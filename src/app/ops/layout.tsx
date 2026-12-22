import React from "react";
import { AppShell } from "@/components/AppShell";
import { getSessionFromCookies } from "@/lib/auth";

export default async function OpsLayout({ children }: { children: React.ReactNode }) {
  const session = await getSessionFromCookies();
  return (
    <AppShell
      workspace="ops"
      userName={session?.name ?? "Team Operations"}
      userSub="FlashNow Platform Control"
    >
      {children}
    </AppShell>
  );
}
