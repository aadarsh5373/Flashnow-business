import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { getDb } from "@/lib/dataStore";
import { buildReconciliationSummary } from "@/lib/ledger";
import { STORE_ROLES } from "@/lib/types";

export async function GET() {
  const auth = await requireRole(STORE_ROLES);
  if ("response" in auth) return auth.response;
  const storeId = auth.user.storeId;
  if (!storeId) return NextResponse.json({ error: "No store linked" }, { status: 403 });

  const db = getDb();
  const invoices = db.invoices
    .filter((i) => i.storeId === storeId)
    .sort((a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime());
  const settlements = db.settlements
    .filter((s) => s.storeId === storeId)
    .sort((a, b) => new Date(b.periodEnd).getTime() - new Date(a.periodEnd).getTime());
  const ledger = (db.ledger ?? [])
    .filter((l) => l.storeId === storeId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 100);

  const recon = buildReconciliationSummary();
  const tcsSummary = recon.gstr8Rows.find((r) => r.storeId === storeId) ?? null;

  return NextResponse.json({ invoices, settlements, ledger, tcsSummary });
}
