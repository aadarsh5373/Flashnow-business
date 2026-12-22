import React from "react";
import { AppShell } from "@/components/AppShell";
import { getSessionFromCookies } from "@/lib/auth";
import { getDb } from "@/lib/dataStore";

export default async function RiderLayout({ children }: { children: React.ReactNode }) {
  const session = await getSessionFromCookies();
  const db = getDb();
  const rider = session ? db.riders.find((r) => r.userId === session.id) : undefined;
  return (
    <AppShell
      workspace="rider"
      userName={session?.name ?? "Rider"}
      userSub={rider ? `${rider.vehicleType.replace("_", " ")} · ${rider.zoneId}` : "Delivery Partner"}
    >
      {children}
    </AppShell>
  );
}
