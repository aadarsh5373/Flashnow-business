import type { AppDatabase } from "./demoSeed";
import { generateId } from "./security";
import type { RuleScope } from "./types";

export interface AuditInput {
  actorUserId: string;
  actorName: string;
  scope: RuleScope;
  scopeKey?: string | null;
  diffJson: Record<string, { before: unknown; after: unknown }>;
  note: string;
}

/**
 * Appends an immutable audit trail entry into the active datastore.
 */
export function recordAuditEvent(db: AppDatabase, input: AuditInput): void {
  db.auditLogs.unshift({
    id: generateId("aud"),
    actorUserId: input.actorUserId,
    actorName: input.actorName,
    scope: input.scope,
    scopeKey: input.scopeKey ?? null,
    diffJson: input.diffJson,
    note: input.note,
    createdAt: new Date().toISOString(),
  });
}
