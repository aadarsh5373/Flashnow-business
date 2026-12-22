import React from "react";
import { AppShell } from "@/components/AppShell";
import { getSessionFromCookies } from "@/lib/auth";
import { getDb } from "@/lib/dataStore";

export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const session = await getSessionFromCookies();
  const db = getDb();
  const store = session?.storeId ? db.stores.find((s) => s.id === session.storeId) : undefined;
  return (
    <AppShell
      workspace="store"
      userName={session?.name ?? "Store Manager"}
      userSub={store?.storeName ?? "FlashNow Partner Store"}
    >
      {children}
    </AppShell>
  );
}
