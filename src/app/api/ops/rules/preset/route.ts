import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { getDb, invalidateRuleCache, saveDb } from "@/lib/dataStore";
import { DEFAULT_DISPATCH_RULES, diffRules, DispatchRulesSchema, RULE_PRESETS } from "@/lib/rules";
import { generateId } from "@/lib/security";
import { OPS_ROLES } from "@/lib/types";

const PresetSchema = z.object({
  presetName: z.enum(["Normal", "Peak Rush", "Rain / Weather", "Low-Volume Night"]),
});

export async function POST(req: Request) {
  const auth = await requireRole(OPS_ROLES);
  if ("response" in auth) return auth.response;

  const parsed = PresetSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Unknown preset" }, { status: 400 });
  }

  const preset = RULE_PRESETS[parsed.data.presetName];
  const merged = DispatchRulesSchema.parse({ ...DEFAULT_DISPATCH_RULES, ...preset.rules });

  const db = getDb();
  const prev = db.ruleConfigs.find((r) => r.scope === "GLOBAL" && r.isActive);
  const now = new Date().toISOString();
  const nextVersion = (prev?.version ?? 0) + 1;
  const diff = prev ? diffRules(prev.rules, merged) : {};

  if (prev) prev.isActive = false;

  const nextConfig = {
    id: generateId("rule"),
    scope: "GLOBAL" as const,
    scopeKey: null,
    presetName: parsed.data.presetName,
    version: nextVersion,
    isActive: true,
    rules: merged,
    updatedByUserId: auth.user.id,
    updatedByName: auth.user.name,
    updatedAt: now,
    createdAt: now,
  };

  db.ruleConfigs.unshift(nextConfig);
  db.auditLogs.unshift({
    id: generateId("aud"),
    actorUserId: auth.user.id,
    actorName: auth.user.name,
    scope: "GLOBAL",
    scopeKey: null,
    diffJson: diff,
    note: `Applied one-click preset: ${parsed.data.presetName}`,
    createdAt: now,
  });

  saveDb(db);
  await invalidateRuleCache();

  return NextResponse.json({ ok: true, config: nextConfig });
}
