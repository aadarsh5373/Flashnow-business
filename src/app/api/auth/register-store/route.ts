import { NextResponse } from "next/server";
import { z } from "zod";
import { recordAuditEvent } from "@/lib/audit";
import { attachSessionCookie } from "@/lib/auth";
import { getDb, saveDb } from "@/lib/dataStore";
import { maskBankAccount } from "@/lib/gst";
import {
  checkRateLimit,
  getClientIp,
  rateLimitExceededResponse,
} from "@/lib/rateLimit";
import { generateId, hashPassword, signSessionToken } from "@/lib/security";
import type { SessionUser, StoreDocumentType } from "@/lib/types";
import {
  BANK_ACCOUNT_REGEX,
  deriveStateFromGstin,
  INDIAN_MOBILE_REGEX,
  isGstStateMatchingStore,
  isPanMatchingGstin,
  isValidGstinFormat,
  isValidIfsc,
  isValidPan,
  PINCODE_REGEX,
  TEN_DIGIT_PHONE_REGEX,
} from "@/lib/validation";

const DocumentInputSchema = z.object({
  type: z.enum([
    "GST_CERTIFICATE",
    "PAN_CARD",
    "CANCELLED_CHEQUE",
    "TRADEMARK_OR_NOC",
    "SIGNATORY_ID",
    "STOREFRONT_PHOTO",
    "LICENSE",
  ]),
  fileName: z.string().min(1).max(160),
  mimeType: z.string().optional(),
  sizeBytes: z.number().int().positive().max(5 * 1024 * 1024).optional(),
});

const RegisterStoreSchema = z
  .object({
    // Step 1: Account & Role
    fullName: z.string().trim().min(2, "Enter your full name"),
    email: z.string().trim().email("Enter a valid work email"),
    phone: z
      .string()
      .trim()
      .regex(INDIAN_MOBILE_REGEX, "Enter a valid 10-digit Indian mobile number (6–9 prefix)"),
    password: z.string().min(6, "Password must be at least 6 characters"),
    companyRole: z.enum(["OWNER", "STORE_MANAGER", "OPERATIONS", "DISPATCH_STAFF", "ACCOUNTS"]),

    // Step 2: Company & Legal (Myntra-grade compliance)
    brandName: z.string().trim().min(2, "Enter your brand name"),
    legalName: z.string().trim().min(2, "Enter legal entity name"),
    gstNumber: z
      .string()
      .trim()
      .transform((v) => v.toUpperCase())
      .refine(isValidGstinFormat, "Invalid 15-character Indian GSTIN format"),
    panNumber: z
      .string()
      .trim()
      .transform((v) => v.toUpperCase())
      .refine(isValidPan, "Mandatory: enter a valid 10-character Business PAN"),
    brandOwnership: z.enum(["BRAND_OWNER", "AUTHORIZED_RESELLER"]).default("BRAND_OWNER"),
    trademarkOrNocRef: z
      .string()
      .trim()
      .min(3, "Enter Trademark Certificate No. or Brand Authorization NOC ref"),
    authorizedSignatoryName: z.string().trim().min(2, "Enter authorized signatory name"),
    authorizedSignatoryRole: z.string().trim().min(2).default("Director / Partner"),
    category: z.string().trim().min(2),
    fssaiOrLicense: z.string().trim().optional().nullable(),
    documents: z.array(DocumentInputSchema).optional(),
    documentNames: z.array(z.string()).optional(),

    // Step 3: Store & Location
    storeName: z.string().trim().min(2, "Enter store display name"),
    storeCode: z
      .string()
      .trim()
      .transform((v) => v.toUpperCase())
      .refine((v) => /^[A-Z0-9-]{3,24}$/.test(v), "Store code must be 3–24 chars (A–Z, 0–9, -)"),
    addressLine1: z.string().trim().min(5, "Enter full street address"),
    addressLine2: z.string().trim().optional().nullable(),
    landmark: z.string().trim().optional().nullable(),
    city: z.string().trim().min(2, "Enter city"),
    state: z.string().trim().min(2, "Enter state"),
    pincode: z.string().trim().regex(PINCODE_REGEX, "Enter a valid 6-digit pincode"),
    zoneId: z.string().trim().default("BLR-CENTRAL"),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    contactPhone: z
      .string()
      .trim()
      .regex(TEN_DIGIT_PHONE_REGEX, "Enter an exact 10-digit store pickup phone number"),
    pickupInstructions: z.string().trim().max(400).optional().nullable(),
    openTime: z.string().regex(/^\d{2}:\d{2}$/).default("10:00"),
    closeTime: z.string().regex(/^\d{2}:\d{2}$/).default("21:30"),
    avgPrepMinutes: z.number().int().min(3).max(90).default(12),
    tryAndBuyEnabled: z.boolean().default(true),
    returnWindowDays: z.number().int().min(0).max(30).default(7),

    // Step 4: Bank & Billing
    bankHolderName: z.string().trim().min(2, "Enter bank account holder name"),
    bankName: z.string().trim().min(2, "Enter bank name"),
    bankAccountType: z.enum(["CURRENT", "LLP", "SAVINGS"]).default("CURRENT"),
    bankAccountNumber: z
      .string()
      .trim()
      .regex(BANK_ACCOUNT_REGEX, "Enter a valid 9–18 digit bank account number"),
    bankIfsc: z
      .string()
      .trim()
      .transform((v) => v.toUpperCase())
      .refine(isValidIfsc, "Invalid IFSC code (e.g. HDFC0001245)"),
    billingEmail: z.string().trim().email("Enter a valid billing email"),
  })
  .superRefine((data, ctx) => {
    if (!isPanMatchingGstin(data.gstNumber, data.panNumber)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["panNumber"],
        message: "PAN must match characters 3–12 of your GSTIN",
      });
    }
    if (!isGstStateMatchingStore(data.gstNumber, data.state)) {
      const derived = deriveStateFromGstin(data.gstNumber);
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["state"],
        message: `Store state (${data.state}) must match GSTIN registered state (${derived.stateName})`,
      });
    }
  });

export async function POST(req: Request) {
  const rl = checkRateLimit(`register-store:${getClientIp(req)}`, 10, 15 * 60_000);
  if (!rl.allowed) {
    return rateLimitExceededResponse(rl.retryAfterSeconds);
  }

  try {
    const body = await req.json();
    const parsed = RegisterStoreSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const db = getDb();
    const normalizedEmail = d.email.toLowerCase();
    const normalizedGst = d.gstNumber;
    const normalizedPan = d.panNumber;
    const normalizedCode = d.storeCode;

    if (db.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }
    if (db.stores.some((s) => s.gstNumber === normalizedGst)) {
      return NextResponse.json(
        { error: "A store with this GSTIN is already registered." },
        { status: 409 }
      );
    }
    if (db.stores.some((s) => s.storeCode === normalizedCode)) {
      return NextResponse.json(
        { error: "Store code already in use. Please pick another." },
        { status: 409 }
      );
    }

    const now = new Date().toISOString();
    const userId = generateId("usr");
    const storeId = generateId("str");
    const gstState = deriveStateFromGstin(normalizedGst);

    const userRole = d.companyRole === "OWNER" ? "STORE_OWNER" : "STORE_MANAGER";
    const passwordHash = await hashPassword(d.password);

    db.users.push({
      id: userId,
      email: normalizedEmail,
      phone: d.phone,
      name: d.fullName,
      passwordHash,
      role: userRole,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });

    const fallbackTypes: StoreDocumentType[] = [
      "GST_CERTIFICATE",
      "PAN_CARD",
      "CANCELLED_CHEQUE",
      "TRADEMARK_OR_NOC",
      "SIGNATORY_ID",
      "STOREFRONT_PHOTO",
    ];
    const documents = d.documents?.length
      ? d.documents.map((doc) => ({
          type: doc.type,
          fileName: doc.fileName,
          mimeType: doc.mimeType,
          sizeBytes: doc.sizeBytes,
          url: `#uploaded-${encodeURIComponent(doc.fileName)}`,
          uploadedAt: now,
        }))
      : (d.documentNames ?? []).map((name, idx) => ({
          type: fallbackTypes[idx] ?? "STOREFRONT_PHOTO",
          fileName: name,
          url: `#uploaded-${encodeURIComponent(name)}`,
          uploadedAt: now,
        }));

    db.stores.push({
      id: storeId,
      ownerUserId: userId,
      companyName: d.brandName,
      legalName: d.legalName,
      gstNumber: normalizedGst,
      panNumber: normalizedPan,
      brandOwnership: d.brandOwnership,
      trademarkOrNocRef: d.trademarkOrNocRef,
      authorizedSignatoryName: d.authorizedSignatoryName,
      authorizedSignatoryRole: d.authorizedSignatoryRole,
      category: d.category,
      fssaiOrLicense: d.fssaiOrLicense || null,
      storeCode: normalizedCode,
      storeName: d.storeName,
      addressLine1: d.addressLine1,
      addressLine2: d.addressLine2 || null,
      landmark: d.landmark || null,
      city: d.city,
      state: gstState.stateName,
      stateCode: gstState.stateCode,
      pincode: d.pincode,
      zoneId: d.zoneId,
      latitude: d.latitude,
      longitude: d.longitude,
      contactPhone: d.contactPhone,
      pickupInstructions: d.pickupInstructions || null,
      openTime: d.openTime,
      closeTime: d.closeTime,
      avgPrepMinutes: d.avgPrepMinutes,
      defaultBagWeightKg: 0.6,
      tryAndBuyEnabled: d.tryAndBuyEnabled,
      returnWindowDays: d.returnWindowDays,
      bankHolderName: d.bankHolderName,
      bankName: d.bankName,
      bankAccountType: d.bankAccountType,
      bankAccountNumber: d.bankAccountNumber,
      bankAccountMasked: maskBankAccount(d.bankAccountNumber),
      bankIfsc: d.bankIfsc,
      billingEmail: d.billingEmail.toLowerCase(),
      documents,
      approvalStatus: "PENDING_VERIFICATION",
      isOpen: false,
      createdAt: now,
      updatedAt: now,
    });

    db.storeMembers.push({
      id: generateId("mem"),
      storeId,
      userId,
      name: d.fullName,
      email: normalizedEmail,
      phone: d.phone,
      companyRole: d.companyRole,
      isActive: true,
      invitedAt: now,
    });

    recordAuditEvent(db, {
      actorUserId: userId,
      actorName: d.fullName,
      scope: "STORE",
      scopeKey: storeId,
      diffJson: {
        approvalStatus: { before: null, after: "PENDING_VERIFICATION" },
        gstNumber: { before: null, after: normalizedGst },
        panNumber: { before: null, after: normalizedPan },
        brandOwnership: { before: null, after: d.brandOwnership },
      },
      note: `New retail store application submitted: ${d.storeName} (${normalizedCode})`,
    });

    saveDb(db);

    const sessionUser: SessionUser = {
      id: userId,
      email: normalizedEmail,
      name: d.fullName,
      phone: d.phone,
      role: userRole,
      storeId,
      storeApprovalStatus: "PENDING_VERIFICATION",
    };
    const token = await signSessionToken(sessionUser);
    const res = NextResponse.json(
      { user: sessionUser, storeId, redirectTo: "/onboarding/pending" },
      { status: 201 }
    );
    return attachSessionCookie(res, token);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Registration failed" },
      { status: 500 }
    );
  }
}
