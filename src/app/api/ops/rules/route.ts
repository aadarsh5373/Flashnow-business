import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { getActiveGlobalRuleConfig, getDb, invalidateRuleCache, saveDb } from "@/lib/dataStore";
import { diffRules, DispatchRulesSchema } from "@/lib/rules";
import { generateId } from "@/lib/security";
import { OPS_ROLES } from "@/lib/types";

export async function GET() {
  const auth = await requireRole(OPS_ROLES);
  if ("response" in auth) return auth.response;

  const active = await getActiveGlobalRuleConfig();
  return NextResponse.json({ config: active });
}

const UpdateRulesSchema = z.object({
  rules: DispatchRulesSchema,
  presetName: z.string().optional(),
  note: z.string().max(300).optional(),
});

export async function PUT(req: Request) {
  const auth = await requireRole(OPS_ROLES);
  if ("response" in auth) return auth.response;

  const parsed = UpdateRulesSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid rule configuration", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const db = getDb();
  const prev = db.ruleConfigs.find((r) => r.scope === "GLOBAL" && r.isActive);
  const now = new Date().toISOString();
  const nextVersion = (prev?.version ?? 0) + 1;
  const diff = prev ? diffRules(prev.rules, parsed.data.rules) : {};

  if (prev) prev.isActive = false;

  const nextConfig = {
    id: generateId("rule"),
    scope: "GLOBAL" as const,
    scopeKey: null,
    presetName: parsed.data.presetName ?? "Custom",
    version: nextVersion,
    isActive: true,
    rules: parsed.data.rules,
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
    note: parsed.data.note ?? `Updated rules to v${nextVersion} (${nextConfig.presetName})`,
    createdAt: now,
  });

  saveDb(db);
  await invalidateRuleCache();

  return NextResponse.json({ ok: true, config: nextConfig, changedKeys: Object.keys(diff) });
}
