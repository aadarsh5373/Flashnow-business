import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, saveDb } from "@/lib/dataStore";
import { calculateItemizedGstBreakdown, roundMoney } from "@/lib/gst";
import { generateId, verifyWebhookSignature } from "@/lib/security";

const MainAppOrderWebhookSchema = z.object({
  orderId: z.string(),
  orderNumber: z.string(),
  slotType: z.enum(["blitz", "standard"]).default("standard"),
  isCod: z.boolean().default(false),
  tryAndBuy: z.boolean().default(false),
  /** Discount funded by the partner store (reduces store GST invoice value). */
  storeDiscount: z.number().min(0).optional(),
  /** Discount funded by FlashNow (platform marketing cost; does NOT reduce store GST base). */
  flashnowDiscount: z.number().min(0).optional(),
  customer: z.object({
    name: z.string(),
    phone: z.string(),
    addressLine1: z.string(),
    addressLine2: z.string().optional(),
    city: z.string(),
    state: z.string(),
    stateCode: z.string().default("29"),
    pincode: z.string(),
    lat: z.number(),
    lng: z.number(),
    deliveryNotes: z.string().optional(),
  }),
  items: z.array(
    z.object({
      orderItemId: z.string(),
      storeId: z.string(),
      productId: z.string(),
      productName: z.string(),
      sku: z.string(),
      quantity: z.number().int().min(1),
      unitPrice: z.number().min(0),
      size: z.string(),
      color: z.string().optional(),
      weightKg: z.number().min(0.05).default(0.6),
      hsnCode: z.string().default("6109"),
      gstRate: z.number().default(12),
      isFragile: z.boolean().optional(),
    })
  ).min(1),
});

/**
 * HMAC-signed inbound webhook from FlashNow Main App.
 * Automatically splits multi-brand orders into separate StoreOrder slices per retail store.
 */
export async function POST(req: Request) {
  const rawBody = await req.text();
  const sig = req.headers.get("x-flashnow-signature");

  if (!verifyWebhookSignature(rawBody, sig)) {
    return NextResponse.json({ error: "Invalid HMAC signature" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Malformed JSON" }, { status: 400 });
  }

  const parsed = MainAppOrderWebhookSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid order webhook payload", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const db = getDb();

  // Idempotency guard: prevent duplicate store orders on webhook retries
  const existing = db.orders.filter((o) => o.orderId === data.orderId);
  if (existing.length > 0) {
    return NextResponse.json(
      {
        ok: true,
        duplicate: true,
        splitCount: existing.length,
        storeOrders: existing.map((o) => ({
          storeOrderId: o.id,
          storeId: o.storeId,
          orderNumber: o.orderNumber,
        })),
      },
      { status: 200 }
    );
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const etaMins = data.slotType === "blitz" ? 45 : 90;

  // Multi-store split: group items by storeId and verify each store is active/approved
  const byStore = new Map<string, typeof data.items>();
  for (const item of data.items) {
    const store = db.stores.find((s) => s.id === item.storeId);
    if (!store || store.approvalStatus !== "APPROVED") {
      return NextResponse.json(
        { error: `Store ${item.storeId} is not found or not approved for live orders.` },
        { status: 422 }
      );
    }
    const arr = byStore.get(item.storeId) ?? [];
    arr.push(item);
    byStore.set(item.storeId, arr);
  }

  const createdStoreOrders: Array<{ storeOrderId: string; storeId: string; orderNumber: string }> = [];
  const totalOrderGross = roundMoney(
    data.items.reduce((s, i) => s + i.quantity * i.unitPrice, 0)
  );
  const incomingStoreDiscount = roundMoney(data.storeDiscount ?? 0);
  const incomingFlashnowDiscount = roundMoney(data.flashnowDiscount ?? 0);

  for (const [storeId, storeItems] of byStore.entries()) {
    const store = db.stores.find((s) => s.id === storeId)!;
    const storeOrderId = generateId("ord");
    const subtotal = roundMoney(
      storeItems.reduce((s, i) => s + i.quantity * i.unitPrice, 0)
    );
    const share = totalOrderGross > 0 ? subtotal / totalOrderGross : 0;
    const sliceStoreDiscount = roundMoney(incomingStoreDiscount * share);
    const sliceFlashnowDiscount = roundMoney(incomingFlashnowDiscount * share);

    // IMPORTANT: GST taxable value is reduced ONLY by storeDiscount, never flashnowDiscount.
    const gst = calculateItemizedGstBreakdown(
      storeItems.map((i) => ({
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        gstRate: i.gstRate,
      })),
      sliceStoreDiscount,
      store.stateCode,
      data.customer.stateCode
    );
    const deliveryFee = data.slotType === "blitz" ? 49 : 0;
    // Customer payable subtracts both storeDiscount and FlashNow-funded discount
    const total = Math.max(
      0,
      roundMoney(subtotal - sliceStoreDiscount - sliceFlashnowDiscount + deliveryFee)
    );
    const totalWeightKg = Number(
      storeItems.reduce((s, i) => s + i.quantity * i.weightKg, 0).toFixed(2)
    );
    const bagCount = Math.max(1, Math.ceil(totalWeightKg / 2.2));
    const suffix = byStore.size > 1 ? `-${storeId.slice(-3).toUpperCase()}` : "";

    db.orders.unshift({
      id: storeOrderId,
      orderId: data.orderId,
      storeId,
      orderNumber: `${data.orderNumber}${suffix}`,
      status: "NEW",
      slotType: data.slotType,
      subtotal,
      discount: sliceStoreDiscount,
      storeDiscount: sliceStoreDiscount,
      flashnowDiscount: sliceFlashnowDiscount,
      taxAmount: gst.taxTotal,
      deliveryFee,
      total,
      totalWeightKg,
      bagCount,
      isCod: data.isCod,
      codAmount: data.isCod ? total : 0,
      tryAndBuy: data.tryAndBuy,
      isFragile: storeItems.some((i) => i.isFragile),
      customerName: data.customer.name,
      customerPhone: data.customer.phone,
      customerAddressLine1: data.customer.addressLine1,
      customerAddressLine2: data.customer.addressLine2 ?? null,
      customerCity: data.customer.city,
      customerState: data.customer.state,
      customerStateCode: data.customer.stateCode,
      customerPincode: data.customer.pincode,
      customerLat: data.customer.lat,
      customerLng: data.customer.lng,
      deliveryNotes: data.customer.deliveryNotes ?? null,
      promisedEtaAt: new Date(now.getTime() + etaMins * 60_000).toISOString(),
      createdAt: nowIso,
      updatedAt: nowIso,
      items: storeItems.map((it) => ({
        id: generateId("oi"),
        storeOrderId,
        orderItemId: it.orderItemId,
        productId: it.productId,
        productName: it.productName,
        sku: it.sku,
        quantity: it.quantity,
        unitPrice: it.unitPrice,
        size: it.size,
        color: it.color ?? null,
        weightKg: it.weightKg,
        hsnCode: it.hsnCode,
        gstRate: it.gstRate,
        returnedQty: 0,
        currentStock: 20,
        checkedOff: false,
      })),
    });

    createdStoreOrders.push({
      storeOrderId,
      storeId,
      orderNumber: `${data.orderNumber}${suffix}`,
    });
  }

  saveDb(db);
  return NextResponse.json({
    ok: true,
    splitCount: createdStoreOrders.length,
    storeOrders: createdStoreOrders,
  }, { status: 201 });
}
