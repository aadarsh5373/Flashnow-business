/**
 * PostgreSQL Prisma Seed Script (for production/shared-DB deployments).
 * Run: `npx tsx prisma/seed.ts`
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { DEFAULT_DISPATCH_RULES } from "../src/lib/rules";

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash("flashnow123", 10);

  const ops = await prisma.user.upsert({
    where: { email: "ops@flashnow.in" },
    update: {},
    create: {
      email: "ops@flashnow.in",
      phone: "9845001100",
      name: "Meera Krishnan",
      passwordHash,
      role: "TEAM_OPS",
    },
  });

  const storeOwner = await prisma.user.upsert({
    where: { email: "store@kalastudios.in" },
    update: {},
    create: {
      email: "store@kalastudios.in",
      phone: "9845112233",
      name: "Ananya Rao",
      passwordHash,
      role: "STORE_OWNER",
    },
  });

  const riderUser = await prisma.user.upsert({
    where: { email: "arjun@rider.flashnow.in" },
    update: {},
    create: {
      email: "arjun@rider.flashnow.in",
      phone: "9900112201",
      name: "Arjun Nair",
      passwordHash,
      role: "RIDER",
    },
  });

  await prisma.retailStore.upsert({
    where: { gstNumber: "29AABCK1234F1Z5" },
    update: {},
    create: {
      ownerUserId: storeOwner.id,
      companyName: "Kala Studios",
      legalName: "Kala Studios Retail Pvt Ltd",
      gstNumber: "29AABCK1234F1Z5",
      category: "Contemporary Apparel",
      storeCode: "KALA-BLR-01",
      storeName: "Kala Studios — Indiranagar Flagship",
      addressLine1: "418, 12th Main Road, HAL 2nd Stage",
      city: "Bengaluru",
      state: "Karnataka",
      stateCode: "29",
      pincode: "560038",
      zoneId: "BLR-CENTRAL",
      latitude: 12.9716,
      longitude: 77.6412,
      contactPhone: "+91 80 4123 8900",
      bankHolderName: "Kala Studios Retail Pvt Ltd",
      bankName: "HDFC Bank",
      bankAccountNumber: "50200045891234",
      bankAccountMasked: "••••••••••1234",
      bankIfsc: "HDFC0001245",
      billingEmail: "accounts@kalastudios.in",
      approvalStatus: "APPROVED",
      isOpen: true,
    },
  });

  await prisma.riderProfile.upsert({
    where: { userId: riderUser.id },
    update: {},
    create: {
      userId: riderUser.id,
      vehicleType: "EV_BIKE",
      vehicleRegNo: "KA-01-EV-4421",
      zoneId: "BLR-CENTRAL",
      isOnline: true,
      currentLat: 12.9682,
      currentLng: 77.6389,
      kycStatus: "VERIFIED",
    },
  });

  const existingRule = await prisma.dispatchRuleConfig.findFirst({
    where: { scope: "GLOBAL", isActive: true },
  });
  if (!existingRule) {
    await prisma.dispatchRuleConfig.create({
      data: {
        scope: "GLOBAL",
        presetName: "Normal",
        version: 1,
        isActive: true,
        rulesJson: DEFAULT_DISPATCH_RULES,
        updatedByUserId: ops.id,
      },
    });
  }

  console.log("Seeded FlashNow Business PostgreSQL records.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
