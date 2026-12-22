import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { getDb, saveDb } from "@/lib/dataStore";
import { generateId, hashPassword } from "@/lib/security";
import { STORE_ROLES } from "@/lib/types";

const UpdateSettingsSchema = z.object({
  isOpen: z.boolean().optional(),
  openTime: z.string().optional(),
  closeTime: z.string().optional(),
  avgPrepMinutes: z.number().int().min(3).max(90).optional(),
  pickupInstructions: z.string().max(400).optional(),
  inviteMember: z
    .object({
      name: z.string().min(2),
      email: z.string().email(),
      phone: z.string().optional(),
      companyRole: z.enum(["STORE_MANAGER", "OPERATIONS", "DISPATCH_STAFF", "ACCOUNTS"]),
    })
    .optional(),
});

export async function GET() {
  const auth = await requireRole(STORE_ROLES);
  if ("response" in auth) return auth.response;
  const storeId = auth.user.storeId;
  if (!storeId) return NextResponse.json({ error: "No store linked" }, { status: 403 });

  const db = getDb();
  const store = db.stores.find((s) => s.id === storeId);
  if (!store) return NextResponse.json({ error: "Store not found" }, { status: 404 });

  const members = db.storeMembers.filter((m) => m.storeId === storeId);
  return NextResponse.json({
    store: {
      ...store,
      bankAccountNumber: undefined, // never return unmasked account number
    },
    members,
  });
}

export async function PATCH(req: Request) {
  const auth = await requireRole(STORE_ROLES);
  if ("response" in auth) return auth.response;
  const storeId = auth.user.storeId;
  if (!storeId) return NextResponse.json({ error: "No store linked" }, { status: 403 });

  const parsed = UpdateSettingsSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid settings payload" }, { status: 400 });
  }

  const db = getDb();
  const store = db.stores.find((s) => s.id === storeId);
  if (!store) return NextResponse.json({ error: "Store not found" }, { status: 404 });

  const d = parsed.data;
  if (typeof d.isOpen === "boolean") store.isOpen = d.isOpen;
  if (d.openTime) store.openTime = d.openTime;
  if (d.closeTime) store.closeTime = d.closeTime;
  if (d.avgPrepMinutes) store.avgPrepMinutes = d.avgPrepMinutes;
  if (typeof d.pickupInstructions === "string") store.pickupInstructions = d.pickupInstructions;
  store.updatedAt = new Date().toISOString();

  if (d.inviteMember) {
    const email = d.inviteMember.email.toLowerCase();
    if (db.users.some((u) => u.email.toLowerCase() === email)) {
      return NextResponse.json({ error: "Email already registered" }, { status: 409 });
    }
    const uid = generateId("usr");
    const now = new Date().toISOString();
    db.users.push({
      id: uid,
      email,
      phone: d.inviteMember.phone ?? null,
      name: d.inviteMember.name,
      passwordHash: await hashPassword("flashnow123"),
      role: d.inviteMember.companyRole === "STORE_MANAGER" ? "STORE_MANAGER" : "STORE_STAFF",
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
    db.storeMembers.push({
      id: generateId("mem"),
      storeId,
      userId: uid,
      name: d.inviteMember.name,
      email,
      phone: d.inviteMember.phone ?? null,
      companyRole: d.inviteMember.companyRole,
      isActive: true,
      invitedAt: now,
    });
  }

  saveDb(db);
  return NextResponse.json({ ok: true, isOpen: store.isOpen });
}
