import { NextResponse } from "next/server";
import { z } from "zod";
import { attachSessionCookie } from "@/lib/auth";
import { getDb } from "@/lib/dataStore";
import {
  checkRateLimit,
  getClientIp,
  rateLimitExceededResponse,
} from "@/lib/rateLimit";
import { signSessionToken, verifyPassword } from "@/lib/security";
import { getHomePathForRole, type SessionUser } from "@/lib/types";

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(4),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = LoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Valid email and password required" }, { status: 400 });
    }

    const rlKey = `login:${getClientIp(req)}:${parsed.data.email.trim().toLowerCase()}`;
    const rl = checkRateLimit(rlKey, 15, 15 * 60_000);
    if (!rl.allowed) {
      return rateLimitExceededResponse(
        rl.retryAfterSeconds,
        `Too many sign-in attempts. Try again in ${rl.retryAfterSeconds}s.`
      );
    }

    const db = getDb();
    const user = db.users.find(
      (u) => u.email.toLowerCase() === parsed.data.email.trim().toLowerCase()
    );
    if (!user || !user.isActive) {
      return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
    }

    const valid = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!valid) {
      return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
    }

    const membership = db.storeMembers.find((m) => m.userId === user.id && m.isActive);
    const ownedStore = db.stores.find((s) => s.ownerUserId === user.id);
    const store = ownedStore ?? (membership ? db.stores.find((s) => s.id === membership.storeId) : undefined);
    const rider = db.riders.find((r) => r.userId === user.id);

    const sessionUser: SessionUser = {
      id: user.id,
      email: user.email,
      name: user.name,
      phone: user.phone,
      role: user.role,
      storeId: store?.id ?? null,
      storeApprovalStatus: store?.approvalStatus ?? null,
      riderId: rider?.id ?? null,
    };

    const token = await signSessionToken(sessionUser);
    const redirectTo =
      store && store.approvalStatus !== "APPROVED" && ["STORE_OWNER", "STORE_MANAGER", "STORE_STAFF"].includes(user.role)
        ? "/onboarding/pending"
        : getHomePathForRole(user.role);

    const res = NextResponse.json({ user: sessionUser, redirectTo });
    return attachSessionCookie(res, token);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Login failed" },
      { status: 500 }
    );
  }
}
