import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { getDb, saveDb } from "@/lib/dataStore";
import { generateId } from "@/lib/security";
import { OPS_ROLES, type SupportTicketRecord } from "@/lib/types";

const CreateTicketSchema = z.object({
  storeId: z.string().optional(),
  storeOrderId: z.string().optional(),
  orderNumber: z.string().optional(),
  category: z.enum([
    "RETURN_DISPUTE",
    "DAMAGED_ITEM",
    "MISSING_OTP",
    "DELAYED_RIDER",
    "PAYOUT",
    "OTHER",
  ]),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).default("MEDIUM"),
  subject: z.string().trim().min(3).max(160),
  description: z.string().trim().min(5).max(2000),
  reportedBy: z.string().trim().min(2).max(100).optional(),
});

const UpdateTicketSchema = z.object({
  id: z.string(),
  status: z.enum(["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"]),
  resolution: z.string().trim().max(2000).optional(),
});

export async function GET() {
  const auth = await requireRole(OPS_ROLES);
  if ("response" in auth) return auth.response;

  const db = getDb();
  const tickets = [...(db.tickets ?? [])].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  return NextResponse.json({ tickets });
}

export async function POST(req: Request) {
  const auth = await requireRole([...OPS_ROLES, "STORE_OWNER", "STORE_MANAGER", "STORE_STAFF"]);
  if ("response" in auth) return auth.response;

  const parsed = CreateTicketSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid support ticket payload", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const db = getDb();
  db.tickets = db.tickets ?? [];
  const storeId = parsed.data.storeId ?? auth.user.storeId ?? null;
  const store = storeId ? db.stores.find((s) => s.id === storeId) : undefined;
  const order = parsed.data.storeOrderId
    ? db.orders.find((o) => o.id === parsed.data.storeOrderId)
    : undefined;

  const nextNum = (db.ticketSequence ?? 1001);
  db.ticketSequence = nextNum + 1;
  const now = new Date().toISOString();

  const ticket: SupportTicketRecord = {
    id: generateId("tkt"),
    ticketNumber: `TKT-${nextNum}`,
    storeId,
    storeName: store?.storeName ?? null,
    storeOrderId: order?.id ?? parsed.data.storeOrderId ?? null,
    orderNumber: order?.orderNumber ?? parsed.data.orderNumber ?? null,
    category: parsed.data.category,
    priority: parsed.data.priority,
    status: "OPEN",
    subject: parsed.data.subject,
    description: parsed.data.description,
    reportedBy: parsed.data.reportedBy ?? auth.user.name,
    resolution: null,
    createdAt: now,
    updatedAt: now,
    resolvedAt: null,
  };

  db.tickets.unshift(ticket);
  saveDb(db);
  return NextResponse.json({ ok: true, ticket }, { status: 201 });
}

export async function PATCH(req: Request) {
  const auth = await requireRole(OPS_ROLES);
  if ("response" in auth) return auth.response;

  const parsed = UpdateTicketSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update payload" }, { status: 400 });
  }

  const db = getDb();
  const ticket = (db.tickets ?? []).find((t) => t.id === parsed.data.id);
  if (!ticket) return NextResponse.json({ error: "Ticket not found" }, { status: 404 });

  const now = new Date().toISOString();
  ticket.status = parsed.data.status;
  ticket.updatedAt = now;
  if (parsed.data.resolution !== undefined) {
    ticket.resolution = parsed.data.resolution;
  }
  if (parsed.data.status === "RESOLVED" || parsed.data.status === "CLOSED") {
    ticket.resolvedAt = now;
  }

  saveDb(db);
  return NextResponse.json({ ok: true, ticket });
}
