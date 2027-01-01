// ============================================
// The audit log, made readable
// ============================================
// vo_audit has one row per table row written. One server action can write
// several rows (a draft move touches the draft and maybe a spin), so rows
// that share a request id read as one entry. Each row's change is boiled
// down to the fields that actually changed.

import type { VoAuditEntry } from "@/lib/vo/types";

export interface FieldChange {
  field: string;
  before: unknown;
  after: unknown;
}

export interface AuditRowChange {
  id: string;
  table: string;
  op: VoAuditEntry["op"];
  rowId: string | null;
  changes: FieldChange[];
}

export interface AuditGroup {
  /** The request id, or the row id for writes with no request. */
  id: string;
  at: string;
  action: string;
  actorName: string | null;
  actorRole: string | null;
  rows: AuditRowChange[];
}

/** Columns that change on every write and say nothing. */
const NOISE = new Set(["updated_at", "version"]);

/** The fields that differ between before and after. Inserts list every
 * field they set; deletes list every field they removed. */
export function changedFields(
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null
): FieldChange[] {
  const keys = new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})]);
  const out: FieldChange[] = [];
  for (const field of keys) {
    if (NOISE.has(field)) continue;
    const b = before?.[field] ?? null;
    const a = after?.[field] ?? null;
    if (JSON.stringify(b) === JSON.stringify(a)) continue;
    out.push({ field, before: b, after: a });
  }
  return out;
}

/** Entries newest first, grouped by request. Expects newest-first input. */
export function groupAudit(entries: VoAuditEntry[]): AuditGroup[] {
  const groups: AuditGroup[] = [];
  const byRequest = new Map<string, AuditGroup>();
  for (const e of entries) {
    const row: AuditRowChange = {
      id: e.id,
      table: e.table_name,
      op: e.op,
      rowId: e.row_id,
      changes: changedFields(e.before, e.after),
    };
    const existing = e.request_id ? byRequest.get(e.request_id) : undefined;
    if (existing) {
      existing.rows.push(row);
      continue;
    }
    const group: AuditGroup = {
      id: e.request_id ?? e.id,
      at: e.created_at,
      action: e.action,
      actorName: e.actor_name,
      actorRole: e.actor_role,
      rows: [row],
    };
    groups.push(group);
    if (e.request_id) byRequest.set(e.request_id, group);
  }
  return groups;
}

export type ActorFilter = "all" | "admin" | "captain" | "none";

/** Search over the action, who did it, the tables and the values. */
export function matchesAudit(group: AuditGroup, query: string, actor: ActorFilter): boolean {
  if (actor === "none" && group.actorName) return false;
  if (actor === "admin" && group.actorRole !== "admin") return false;
  if (actor === "captain" && group.actorRole !== "captain") return false;
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const hay = [
    group.action,
    group.actorName ?? "",
    ...group.rows.map((r) => `${r.table} ${tableLabel(r.table)} ${JSON.stringify(r.changes)}`),
  ]
    .join(" ")
    .toLowerCase();
  return hay.includes(q);
}

const TABLES: Record<string, string> = {
  vo_teams: "TEAM",
  vo_players: "PLAYER",
  vo_games: "GAME",
  vo_earners: "EARNER",
  vo_draft_templates: "TEMPLATE",
  vo_matches: "MATCH",
  vo_drafts: "DRAFT",
  vo_draft_secrets: "SECRET PICK",
  vo_lineups: "LINEUP",
  vo_swap_tokens: "SWAP",
  vo_points: "POINTS",
  vo_spins: "UNBOXING",
  vo_bracket_nodes: "BRACKET",
  vo_settings: "SETTINGS",
  vo_prelim_runs: "TORCH RUN",
  vo_kahoot: "KAHOOT",
  vo_admin_duties: "ADMIN DUTIES",
  vo_plan_tasks: "PLAN",
  vo_snapshots: "SAVE POINT",
  users: "ACCOUNT",
};

export function tableLabel(table: string): string {
  return TABLES[table] ?? table.replace(/^vo_/, "").toUpperCase();
}

/** A value, short enough for one line. */
export function showValue(v: unknown, max = 80): string {
  if (v === null || v === undefined) return "—";
  const s = typeof v === "string" ? v : JSON.stringify(v);
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}
