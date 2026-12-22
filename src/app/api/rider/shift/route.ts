import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { getDb, saveDb } from "@/lib/dataStore";

const ShiftSchema = z.object({
  status: z.enum(["ONLINE", "BREAK", "OFFLINE"]),
});

export async function POST(req: Request) {
  const auth = await requireRole(["RIDER"]);
  if ("response" in auth) return auth.response;

  const parsed = ShiftSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid shift status" }, { status: 400 });
  }

  const db = getDb();
  const rider = db.riders.find(
    (r) => r.id === auth.user.riderId || r.userId === auth.user.id
  );
  if (!rider) return NextResponse.json({ error: "Rider not found" }, { status: 404 });

  if (parsed.data.status !== "OFFLINE" && rider.kycStatus !== "VERIFIED") {
    return NextResponse.json(
      {
        error:
          rider.kycStatus === "PENDING"
            ? "Your rider KYC is under Team Operations review. You can go online once verified."
            : "Your rider KYC was rejected. Contact Team Operations before going online.",
      },
      { status: 403 }
    );
  }

  if (parsed.data.status === "OFFLINE") {
    const heldCount = db.dispatchJobs.filter(
      (j) =>
        j.riderId === rider.id &&
        ["PICKED_UP", "DELIVERING"].includes(j.state)
    ).length;
    if (heldCount > 0) {
      return NextResponse.json(
        {
          error: `Cannot go offline while holding ${heldCount} active parcel(s). Complete deliveries or ask Team Ops to reassign.`,
        },
        { status: 409 }
      );
    }
    rider.isOnline = false;
    rider.isOnBreak = false;
  } else if (parsed.data.status === "BREAK") {
    rider.isOnline = true;
    rider.isOnBreak = true;
  } else {
    rider.isOnline = true;
    rider.isOnBreak = false;
  }

  rider.updatedAt = new Date().toISOString();
  saveDb(db);
  return NextResponse.json({
    ok: true,
    isOnline: rider.isOnline,
    isOnBreak: rider.isOnBreak,
  });
}
