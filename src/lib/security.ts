import { createHash, createHmac, randomInt, timingSafeEqual } from "crypto";
import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import type { SessionUser, UserRole } from "./types";

export const AUTH_COOKIE_NAME = "fn_biz_session";
export const JWT_ISSUER = process.env.JWT_ISSUER || "flashnow.api";
export const JWT_AUDIENCE = process.env.JWT_AUDIENCE || "flashnow.clients";

function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET || "flashnow-dev-secret-change-in-production-min-32-chars";
  return new TextEncoder().encode(secret);
}

function getOtpSalt(): string {
  return process.env.OTP_SECRET_SALT || "flashnow-otp-salt-dev";
}

function getWebhookSecret(): string {
  return process.env.WEBHOOK_SECRET || "flashnow-webhook-hmac-secret-dev";
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function generateOtp6(): string {
  return String(randomInt(100000, 999999));
}

export function hashOtp(otp: string, jobId: string): string {
  return createHash("sha256")
    .update(`${getOtpSalt()}:${jobId}:${otp.trim()}`)
    .digest("hex");
}

export function verifyOtpHash(otp: string, jobId: string, expectedHash: string): boolean {
  const actual = Buffer.from(hashOtp(otp, jobId), "hex");
  const expected = Buffer.from(expectedHash, "hex");
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}

export function signWebhookPayload(rawBody: string): string {
  return createHmac("sha256", getWebhookSecret()).update(rawBody).digest("hex");
}

export function verifyWebhookSignature(rawBody: string, signatureHeader: string | null): boolean {
  if (!signatureHeader) return false;
  const cleaned = signatureHeader.replace(/^sha256=/i, "").trim();
  const expectedHex = signWebhookPayload(rawBody);
  const actual = Buffer.from(cleaned, "hex");
  const expected = Buffer.from(expectedHex, "hex");
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}

export interface JwtClaims {
  sub: string;
  email: string;
  name: string;
  role: UserRole;
  phone?: string | null;
  storeId?: string | null;
  storeApprovalStatus?: string | null;
  riderId?: string | null;
}

export async function signSessionToken(user: SessionUser): Promise<string> {
  return new SignJWT({
    email: user.email,
    name: user.name,
    role: user.role,
    phone: user.phone ?? null,
    storeId: user.storeId ?? null,
    storeApprovalStatus: user.storeApprovalStatus ?? null,
    riderId: user.riderId ?? null,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getJwtSecret());
}

export async function verifySessionToken(token: string): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret(), {
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      algorithms: ["HS256"],
    });
    if (!payload.sub || !payload.role || !payload.email) return null;
    return {
      id: String(payload.sub),
      email: String(payload.email),
      name: String(payload.name ?? payload.email),
      phone: payload.phone ? String(payload.phone) : null,
      role: String(payload.role) as UserRole,
      storeId: payload.storeId ? String(payload.storeId) : null,
      storeApprovalStatus: payload.storeApprovalStatus
        ? (String(payload.storeApprovalStatus) as SessionUser["storeApprovalStatus"])
        : null,
      riderId: payload.riderId ? String(payload.riderId) : null,
    };
  } catch {
    return null;
  }
}

export function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}${rand}`;
}
