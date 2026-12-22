import { NextResponse } from "next/server";
import { attachSessionCookie, getSessionFromCookies } from "@/lib/auth";
import { getDb } from "@/lib/dataStore";
import { signSessionToken } from "@/lib/security";

export async function GET() {
  const session = await getSessionFromCookies();
  if (!session) {
    return NextResponse.json({ user: null }, { status: 401 });
  }
  const db = getDb();
  const store = session.storeId ? db.stores.find((s) => s.id === session.storeId) : null;
  const rider = session.riderId ? db.riders.find((r) => r.id === session.riderId) : null;
  const freshApprovalStatus = store?.approvalStatus ?? session.storeApprovalStatus;
  const refreshedUser = {
    ...session,
    storeApprovalStatus: freshApprovalStatus,
  };

  const res = NextResponse.json({
    user: refreshedUser,
    store: store
      ? {
          id: store.id,
          storeName: store.storeName,
          companyName: store.companyName,
          storeCode: store.storeCode,
          approvalStatus: store.approvalStatus,
          reviewNote: store.reviewNote,
          isOpen: store.isOpen,
        }
      : null,
    rider: rider
      ? {
          id: rider.id,
          vehicleType: rider.vehicleType,
          isOnline: rider.isOnline,
          isOnBreak: rider.isOnBreak,
          zoneId: rider.zoneId,
        }
      : null,
  });

  if (store && store.approvalStatus !== session.storeApprovalStatus) {
    const token = await signSessionToken(refreshedUser);
    attachSessionCookie(res, token);
  }

  return res;
}
