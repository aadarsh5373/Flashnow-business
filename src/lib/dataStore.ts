import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "fs";
import path from "path";
import { createSeedDatabase, type AppDatabase } from "./demoSeed";
import { CACHE_KEYS, cacheDel, cacheGet, cacheSet } from "./cache";
import { DEFAULT_DISPATCH_RULES, type DispatchRuleConfigRecord, type DispatchRules } from "./rules";
import type { RuleScope } from "./types";

const DATA_DIR = path.join(process.cwd(), ".data");
const DB_FILE = path.join(DATA_DIR, "flashnow-business-db.json");

let memoryDb: AppDatabase | null = null;

function ensureLoaded(): AppDatabase {
  if (memoryDb) return memoryDb;

  try {
    if (existsSync(DB_FILE)) {
      const raw = readFileSync(DB_FILE, "utf-8");
      const parsed = JSON.parse(raw) as Partial<AppDatabase>;
      // Safely backfill newly added collections on older persisted JSON DB files
      memoryDb = {
        ...parsed,
        ledger: parsed.ledger ?? [],
        tickets: parsed.tickets ?? [],
        storeInvoiceSequences: parsed.storeInvoiceSequences ?? {},
        storeCreditNoteSequences: parsed.storeCreditNoteSequences ?? {},
        ticketSequence: parsed.ticketSequence ?? 1001,
      } as AppDatabase;
      return memoryDb;
    }
  } catch {
    // Re-seed if corrupt
  }

  memoryDb = createSeedDatabase();
  persistDb(memoryDb);
  return memoryDb;
}

function persistDb(db: AppDatabase): void {
  try {
    if (!existsSync(DATA_DIR)) {
      mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmp = `${DB_FILE}.tmp`;
    writeFileSync(tmp, JSON.stringify(db, null, 2), "utf-8");
    renameSync(tmp, DB_FILE);
  } catch {
    // Non-fatal in read-only environments; stays in memory
  }
}

export function getDb(): AppDatabase {
  return ensureLoaded();
}

export function saveDb(db: AppDatabase): void {
  memoryDb = db;
  persistDb(db);
}

export function resetDbToSeed(): AppDatabase {
  const seeded = createSeedDatabase();
  saveDb(seeded);
  return seeded;
}

export async function getActiveGlobalRuleConfig(): Promise<DispatchRuleConfigRecord> {
  const cached = await cacheGet<DispatchRuleConfigRecord>(CACHE_KEYS.GLOBAL_RULES);
  if (cached) return cached;

  const db = getDb();
  const active =
    db.ruleConfigs.find((r) => r.scope === "GLOBAL" && r.isActive) ?? {
      id: "rule_fallback",
      scope: "GLOBAL" as RuleScope,
      scopeKey: null,
      presetName: "Normal",
      version: 1,
      isActive: true,
      rules: { ...DEFAULT_DISPATCH_RULES },
      updatedByUserId: "system",
      updatedByName: "System",
      updatedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    };

  await cacheSet(CACHE_KEYS.GLOBAL_RULES, active, 300);
  return active;
}

export async function getActiveGlobalRules(): Promise<DispatchRules> {
  const cfg = await getActiveGlobalRuleConfig();
  return cfg.rules;
}

export async function invalidateRuleCache(): Promise<void> {
  await cacheDel(CACHE_KEYS.GLOBAL_RULES);
  await cacheDel(CACHE_KEYS.SCOPED_RULES);
}
