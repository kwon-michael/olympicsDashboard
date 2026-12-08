// ============================================
// Points — the ledger's arithmetic
// ============================================
// Pure functions, shared by the server actions (which decide) and the pages
// (which display). Nothing here reads or writes the database.
//
// The ledger is the only place points live. A team's score is the sum of its
// entries that aren't voided; there is no stored total to drift out of step.

import {
  POINTS_BLOCKS,
  type PointsBlock,
  type VoEarner,
  type VoPointsEntry,
  type VoTeam,
} from "@/lib/vo/types";

export type BlockTotals = Record<PointsBlock, number>;

export interface StandingRow {
  team: VoTeam;
  total: number;
  byBlock: BlockTotals;
  /** Competition rank: teams level on points share it (1, 1, 3, …). */
  rank: number;
  /** True when another team has the same total. */
  tied: boolean;
}

const emptyTotals = (): BlockTotals => ({ block1: 0, block2: 0, block3: 0, conduct: 0 });

/**
 * The standings, best first. Ties are shown, not broken: teams on the same
 * total share a rank and are flagged, and they're listed in the teams' own
 * order. Tiebreakers are the admin's call when seeds are locked.
 */
export function computeStandings(
  teams: VoTeam[],
  entries: Pick<VoPointsEntry, "team_id" | "amount" | "block" | "voided">[]
): StandingRow[] {
  const totals = new Map<string, BlockTotals>(teams.map((t) => [t.id, emptyTotals()]));
  for (const e of entries) {
    if (e.voided) continue;
    const t = totals.get(e.team_id);
    if (t) t[e.block] += e.amount;
  }

  const rows = teams.map((team) => {
    const byBlock = totals.get(team.id)!;
    const total = POINTS_BLOCKS.reduce((sum, b) => sum + byBlock[b.key], 0);
    return { team, byBlock, total, rank: 0, tied: false };
  });

  rows.sort((a, b) => b.total - a.total || a.team.sort_order - b.team.sort_order);

  const counts = new Map<number, number>();
  for (const r of rows) counts.set(r.total, (counts.get(r.total) ?? 0) + 1);
  rows.forEach((r, i) => {
    r.rank = i > 0 && rows[i - 1].total === r.total ? rows[i - 1].rank : i + 1;
    r.tied = (counts.get(r.total) ?? 0) > 1;
  });
  return rows;
}

// ---- Turning an admin's input into a ledger entry ----

export interface PointsInput {
  /** An earner from the config, or omitted for a custom entry. */
  earnerKey?: string | null;
  /** How many times the earner was earned, e.g. 4 players qualified. */
  quantity?: number;
  /** Custom entries only. */
  amount?: number;
  block?: PointsBlock;
  note?: string | null;
}

export interface PointsValues {
  amount: number;
  block: PointsBlock;
  earner_key: string | null;
  note: string | null;
}

export const MAX_QUANTITY = 50;
export const MAX_AMOUNT = 200;
export const MAX_NOTE = 200;

const BLOCK_KEYS = POINTS_BLOCKS.map((b) => b.key);

/**
 * Validates an entry and works out its amount and block. Returns the values to
 * write, or the reason they can't be written.
 *
 * With an earner, the amount is the earner's points times the quantity and the
 * block is the earner's: the admin can't type a different number by accident.
 * Without one it's a custom entry, which must say why.
 */
export function resolvePointsInput(
  input: PointsInput,
  earners: Pick<VoEarner, "key" | "label" | "points" | "block" | "active">[]
): { ok: true; values: PointsValues } | { ok: false; error: string } {
  const note = input.note?.trim() ? input.note.trim() : null;
  if (note && note.length > MAX_NOTE) {
    return { ok: false, error: `Keep the note to ${MAX_NOTE} characters.` };
  }

  if (input.earnerKey) {
    const earner = earners.find((e) => e.key === input.earnerKey);
    if (!earner) return { ok: false, error: "That earner no longer exists." };
    if (!earner.active) return { ok: false, error: `"${earner.label}" is switched off.` };

    const quantity = input.quantity ?? 1;
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
      return { ok: false, error: `Quantity must be a whole number from 1 to ${MAX_QUANTITY}.` };
    }
    return {
      ok: true,
      values: {
        amount: earner.points * quantity,
        block: earner.block,
        earner_key: earner.key,
        note: quantity > 1 ? [`x${quantity}`, note].filter(Boolean).join(" ") : note,
      },
    };
  }

  const amount = input.amount;
  if (amount === undefined || !Number.isInteger(amount) || amount === 0 || Math.abs(amount) > MAX_AMOUNT) {
    return { ok: false, error: `Points must be a whole number from -${MAX_AMOUNT} to ${MAX_AMOUNT}, and not 0.` };
  }
  if (!input.block || !BLOCK_KEYS.includes(input.block)) {
    return { ok: false, error: "Pick which block the points count towards." };
  }
  if (!note) return { ok: false, error: "A custom entry needs a note saying what it's for." };

  return { ok: true, values: { amount, block: input.block, earner_key: null, note } };
}

// ---- Quick entry: a batch of earner taps ----

export interface BatchItem {
  teamId: string;
  earnerKey: string;
  quantity: number;
}

export type BatchRow = PointsValues & { team_id: string };

/**
 * Turns a batch from the quick-entry grid into ledger rows, one per team and
 * earner. Any bad item fails the whole batch, so a batch is saved whole or not
 * at all.
 */
export function resolveBatch(
  items: BatchItem[],
  earners: Pick<VoEarner, "key" | "label" | "points" | "block" | "active">[],
  note?: string | null
): { ok: true; rows: BatchRow[] } | { ok: false; error: string } {
  const live = items.filter((i) => i.quantity !== 0);
  if (live.length === 0) return { ok: false, error: "Nothing to save yet: tap a cell to add points." };

  const rows: BatchRow[] = [];
  for (const item of live) {
    const r = resolvePointsInput({ earnerKey: item.earnerKey, quantity: item.quantity, note }, earners);
    if (!r.ok) return r;
    rows.push({ ...r.values, team_id: item.teamId });
  }
  return { ok: true, rows };
}

// ---- The ledger, grouped by save ----

export interface LedgerGroup<E> {
  /** The batch id, or the entry's own id for an entry saved on its own. */
  key: string;
  batchId: string | null;
  entries: E[];
}

/**
 * Groups a newest-first ledger by save, keeping the order: every entry from
 * one SAVE ALL (or one multi-team award) becomes one group, placed where its
 * newest entry was. Entries with no batch stay on their own.
 */
export function groupLedger<E extends Pick<VoPointsEntry, "id" | "batch_id">>(
  entries: E[]
): LedgerGroup<E>[] {
  const groups: LedgerGroup<E>[] = [];
  const byBatch = new Map<string, LedgerGroup<E>>();
  for (const e of entries) {
    if (!e.batch_id) {
      groups.push({ key: e.id, batchId: null, entries: [e] });
      continue;
    }
    let g = byBatch.get(e.batch_id);
    if (!g) {
      g = { key: e.batch_id, batchId: e.batch_id, entries: [] };
      byBatch.set(e.batch_id, g);
      groups.push(g);
    }
    g.entries.push(e);
  }
  return groups;
}

/** "+3" / "-2" / "0", for display. */
export function signed(n: number): string {
  return n > 0 ? `+${n}` : `${n}`;
}

/** What an entry is for, in words: the earner's label, the note, or both. */
export function describeEntry(
  entry: Pick<VoPointsEntry, "earner_key" | "note">,
  earnerLabels: Map<string, string>
): string {
  const label = entry.earner_key ? earnerLabels.get(entry.earner_key) ?? entry.earner_key : null;
  if (label && entry.note) return `${label} (${entry.note})`;
  return label ?? entry.note ?? "Points";
}
