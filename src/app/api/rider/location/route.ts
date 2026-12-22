import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { CACHE_KEYS, cacheSet } from "@/lib/cache";
import { getDb, saveDb } from "@/lib/dataStore";

const LocationSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  headingDegrees: z.number().min(0).max(360).optional(),
});

export async function POST(req: Request) {
  const auth = await requireRole(["RIDER"]);
  if ("response" in auth) return auth.response;

  const parsed = LocationSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid GPS coordinates" }, { status: 400 });
  }

  const db = getDb();
  const rider = db.riders.find(
    (r) => r.id === auth.user.riderId || r.userId === auth.user.id
  );
  if (!rider) return NextResponse.json({ error: "Rider not found" }, { status: 404 });

  rider.currentLat = parsed.data.lat;
  rider.currentLng = parsed.data.lng;
  if (typeof parsed.data.headingDegrees === "number") {
    rider.headingDegrees = parsed.data.headingDegrees;
  }
  rider.lastLocationAt = new Date().toISOString();
  saveDb(db);

  await cacheSet(
    CACHE_KEYS.riderLocation(rider.id),
    { lat: rider.currentLat, lng: rider.currentLng, updatedAt: rider.lastLocationAt },
    120
  );

  return NextResponse.json({ ok: true, lastLocationAt: rider.lastLocationAt });
}
