import { SignJWT, jwtVerify } from "jose";
import type { SessionUser, UserRole } from "./types";

export const AUTH_COOKIE_NAME = "fn_biz_session";
export const JWT_ISSUER = process.env.JWT_ISSUER || "flashnow.api";
export const JWT_AUDIENCE = process.env.JWT_AUDIENCE || "flashnow.clients";

function getJwtSecret(): Uint8Array {
  const secret =
    process.env.JWT_SECRET || "flashnow-dev-secret-change-in-production-min-32-chars";
  return new TextEncoder().encode(secret);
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
