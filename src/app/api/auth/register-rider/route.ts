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
import type { RiderDocument, SessionUser } from "@/lib/types";
import {
  AADHAAR_REGEX,
  BANK_ACCOUNT_REGEX,
  INDIAN_MOBILE_REGEX,
  isValidIfsc,
  isValidPan,
  maskAadhaar,
} from "@/lib/validation";

const RiderDocSchema = z.object({
  type: z.enum([
    "AADHAAR_FRONT",
    "AADHAAR_BACK",
    "PAN_CARD",
    "DRIVING_LICENSE",
    "VEHICLE_RC",
    "INSURANCE",
    "BANK_PROOF",
    "SELFIE",
  ]),
  fileName: z.string().min(1).max(160),
});

const RegisterRiderSchema = z
  .object({
    fullName: z.string().trim().min(2, "Enter your full name as on Aadhaar/PAN"),
    email: z.string().trim().email("Enter a valid email address"),
    phone: z
      .string()
      .trim()
      .regex(INDIAN_MOBILE_REGEX, "Enter a valid 10-digit Indian mobile number"),
    password: z.string().min(6, "Password must be at least 6 characters"),
    dob: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter valid date of birth (YYYY-MM-DD)"),
    emergencyContactName: z.string().trim().min(2, "Enter emergency contact name"),
    emergencyContactPhone: z
      .string()
      .trim()
      .regex(INDIAN_MOBILE_REGEX, "Enter a valid 10-digit emergency contact number"),
    panNumber: z
      .string()
      .trim()
      .transform((v) => v.toUpperCase())
      .refine(isValidPan, "Mandatory: enter a valid 10-character PAN"),
    aadhaarNumber: z
      .string()
      .trim()
      .regex(AADHAAR_REGEX, "Mandatory: enter a valid 12-digit Aadhaar number"),
    vehicleType: z.enum(["EV_BIKE", "SCOOTER", "CARGO_BIKE", "VAN"]),
    vehicleRegNo: z.string().trim().transform((v) => v.toUpperCase()).optional().nullable(),
    drivingLicenseNo: z.string().trim().transform((v) => v.toUpperCase()).optional().nullable(),
    insurancePolicyNo: z.string().trim().optional().nullable(),
    zoneId: z.string().trim().min(2).default("BLR-CENTRAL"),
    bankHolderName: z.string().trim().min(2, "Enter bank account holder name"),
    bankName: z.string().trim().min(2, "Enter bank name"),
    bankAccountNumber: z
      .string()
      .trim()
      .regex(BANK_ACCOUNT_REGEX, "Enter a valid 9–18 digit bank account number"),
    bankIfsc: z
      .string()
      .trim()
      .transform((v) => v.toUpperCase())
      .refine(isValidIfsc, "Invalid IFSC code (e.g. HDFC0001245)"),
    documents: z.array(RiderDocSchema).optional(),
  })
  .superRefine((data, ctx) => {
    const birth = new Date(data.dob);
    const age = (Date.now() - birth.getTime()) / (365.25 * 86_400_000);
    if (Number.isNaN(age) || age < 18) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["dob"],
        message: "Rider must be at least 18 years old",
      });
    }
    // Motorized vehicles require DL, RC, and Insurance
    if (!data.drivingLicenseNo || data.drivingLicenseNo.length < 8) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["drivingLicenseNo"],
        message: "Valid Driving License number is required for this vehicle",
      });
    }
    if (!data.vehicleRegNo || data.vehicleRegNo.length < 6) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["vehicleRegNo"],
        message: "Vehicle Registration (RC) number is required",
      });
    }
    if (!data.insurancePolicyNo || data.insurancePolicyNo.length < 4) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["insurancePolicyNo"],
        message: "Valid vehicle insurance policy number is required",
      });
    }
  });

export async function POST(req: Request) {
  const rl = checkRateLimit(`register-rider:${getClientIp(req)}`, 10, 15 * 60_000);
  if (!rl.allowed) {
    return rateLimitExceededResponse(rl.retryAfterSeconds);
  }

  try {
    const parsed = RegisterRiderSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const db = getDb();
    const email = d.email.toLowerCase();

    if (db.users.some((u) => u.email.toLowerCase() === email)) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }
    if (db.users.some((u) => u.phone === d.phone)) {
      return NextResponse.json(
        { error: "A rider with this mobile number is already registered." },
        { status: 409 }
      );
    }

    const now = new Date().toISOString();
    const userId = generateId("usr");
    const riderId = generateId("rdr");
    const passwordHash = await hashPassword(d.password);

    db.users.push({
      id: userId,
      email,
      phone: d.phone,
      name: d.fullName,
      passwordHash,
      role: "RIDER",
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });

    const kycDocuments: RiderDocument[] = (d.documents ?? []).map((doc) => ({
      type: doc.type,
      fileName: doc.fileName,
      url: `#uploaded-kyc-${encodeURIComponent(doc.fileName)}`,
      uploadedAt: now,
    }));

    db.riders.push({
      id: riderId,
      userId,
      name: d.fullName,
      email,
      phone: d.phone,
      dob: d.dob,
      emergencyContactName: d.emergencyContactName,
      emergencyContactPhone: d.emergencyContactPhone,
      panNumber: d.panNumber,
      aadhaarMasked: maskAadhaar(d.aadhaarNumber), // Never persist raw Aadhaar number
      drivingLicenseNo: d.drivingLicenseNo || null,
      vehicleType: d.vehicleType,
      vehicleRegNo: d.vehicleRegNo || null,
      insurancePolicyNo: d.insurancePolicyNo || null,
      bankHolderName: d.bankHolderName,
      bankName: d.bankName,
      bankAccountMasked: maskBankAccount(d.bankAccountNumber),
      bankIfsc: d.bankIfsc,
      kycDocuments,
      zoneId: d.zoneId,
      isOnline: false,
      isOnBreak: false,
      cashInHand: 0,
      currentLat: 12.9716,
      currentLng: 77.6412,
      headingDegrees: 0,
      lastLocationAt: now,
      kycStatus: "PENDING",
      totalEarnings: 0,
      createdAt: now,
      updatedAt: now,
    });

    recordAuditEvent(db, {
      actorUserId: userId,
      actorName: d.fullName,
      scope: "VEHICLE",
      scopeKey: riderId,
      diffJson: {
        kycStatus: { before: null, after: "PENDING" },
        vehicleType: { before: null, after: d.vehicleType },
        zoneId: { before: null, after: d.zoneId },
      },
      note: `New rider partner KYC submitted: ${d.fullName} (${d.vehicleType})`,
    });

    saveDb(db);

    const sessionUser: SessionUser = {
      id: userId,
      email,
      name: d.fullName,
      phone: d.phone,
      role: "RIDER",
      riderId,
    };
    const token = await signSessionToken(sessionUser);
    const res = NextResponse.json(
      { user: sessionUser, riderId, redirectTo: "/rider" },
      { status: 201 }
    );
    return attachSessionCookie(res, token);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Rider registration failed" },
      { status: 500 }
    );
  }
}
