import { PrismaClient } from "@prisma/client";

declare global {
  // eslint-disable-next-line no-var
  var __flashnowPrisma: PrismaClient | undefined;
}

/**
 * Production PostgreSQL PrismaClient singleton.
 * Only instantiated when DEMO_MODE !== "true" and DATABASE_URL is configured.
 */
export function getPrisma(): PrismaClient | null {
  if (process.env.DEMO_MODE === "true" || !process.env.DATABASE_URL) {
    return null;
  }
  if (!global.__flashnowPrisma) {
    global.__flashnowPrisma = new PrismaClient({
      log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
    });
  }
  return global.__flashnowPrisma;
}
