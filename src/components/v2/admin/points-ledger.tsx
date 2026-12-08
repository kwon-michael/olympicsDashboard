"use client";

import { useMemo, useState } from "react";
import { editPoints, setBatchVoided, setPointsVoided, undoReset, voidEntries } from "@/lib/vo/actions/points";
import { useLive } from "@/lib/vo/live";
import { LEDGER, fetchCaptainAccounts } from "@/lib/vo/queries";
import { describeEntry, groupLedger, signed } from "@/lib/vo/points";
import { formatWhen } from "@/lib/vo/format";
import { useAction } from "@/lib/vo/use-action";
import { POINTS_BLOCKS, type PointsBlock, type VoPointsEntry, type VoTeam } from "@/lib/vo/types";
import { LoadingBlock, Notice, Panel, PixelButton, PixelInput, PixelSelect, TeamSwatch } from "@/components/v2/ui";
import { cn } from "@/lib/utils";

/**
 * The full ledger, filterable, with edit and void on every entry. Entries from
 * one save (a SAVE ALL, or one award to several teams) sit together under a
 * header that voids or restores the whole save in one press.
 */
export function PointsLedger() {
  const { data, isLoading } = useLive(LEDGER.key, LEDGER.tables, LEDGER.fetch);
  // Points are entered by admins, so the admin/captain account list covers
  // every name the "by" column can need.
  const { data: accounts = [] } = useLive("captain-accounts", ["vo_teams"], fetchCaptainAccounts);

  const [team, setTeam] = useState("");
  const [block, setBlock] = useState("");
  const [showVoided, setShowVoided] = useState(true);

  const labels = useMemo(() => new Map((data?.earners ?? []).map((e) => [e.key, e.label])), [data]);
  const names = useMemo(() => new Map(accounts.map((a) => [a.id, a.display_name])), [accounts]);
  const teams = useMemo(() => new Map((data?.teams ?? []).map((t) => [t.id, t])), [data]);

  if (isLoading || !data) return <LoadingBlock />;

  const entries = data.entries.filter(
    (e) => (!team || e.team_id === team) && (!block || e.block === block) && (showVoided || !e.voided)
  );
  const groups = groupLedger(entries);
  // The whole of each save, unfiltered: the header's counts and its VOID SAVE
  // button always mean the entire save, not just what the filters show.
  const fullBatch = (batchId: string) => data.entries.filter((e) => e.batch_id === batchId);

  const live = entries.filter((e) => !e.voided);
  const filtered = !!(team || block);

  const row = (e: VoPointsEntry) => (
    <LedgerRow
      key={`${e.id}|${e.amount}|${e.block}|${e.note}|${e.voided}`}
      entry={e}
      team={teams.get(e.team_id)}
      label={describeEntry(e, labels)}
      by={e.created_by ? names.get(e.created_by) : undefined}
    />
  );

  return (
    <Panel
      title={`LEDGER (${entries.length})`}
      actions={
        <>
          <PixelSelect aria-label="Filter by team" value={team} onChange={(e) => setTeam(e.target.value)} className="w-36 py-1.5 text-xs">
            <option value="">All teams</option>
            {data.teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </PixelSelect>
          <PixelSelect aria-label="Filter by block" value={block} onChange={(e) => setBlock(e.target.value)} className="w-32 py-1.5 text-xs">
            <option value="">All blocks</option>
            {POINTS_BLOCKS.map((b) => (
              <option key={b.key} value={b.key}>
                {b.label}
              </option>
            ))}
          </PixelSelect>
          <label className="font-pixel flex cursor-pointer items-center gap-2 text-[8px] leading-none text-dust">
            <input
              type="checkbox"
              checked={showVoided}
              onChange={(e) => setShowVoided(e.target.checked)}
              className="h-4 w-4 accent-[var(--color-signal)]"
            />
            VOIDED
          </label>
        </>
      }
    >
      <ResetControl
        liveIds={live.map((e) => e.id)}
        total={live.reduce((sum, e) => sum + e.amount, 0)}
        scope={
          filtered
            ? [
                team ? teams.get(team)?.name : "every team",
                block ? POINTS_BLOCKS.find((b) => b.key === block)?.label : "every block",
              ].join(", ")
            : null
        }
      />

      {entries.length === 0 ? (
        <p className="py-4 text-sm text-dust">No entries{team || block ? " match these filters" : " yet"}.</p>
      ) : (
        <ul className="divide-y-2 divide-hairline">
          {groups.map((g) => {
            const whole = g.batchId ? fullBatch(g.batchId) : g.entries;
            if (!g.batchId || whole.length < 2) return g.entries.map(row);
            return (
              <SaveGroup
                key={g.key}
                batchId={g.batchId}
                whole={whole}
                shown={g.entries}
                by={whole[0].created_by ? names.get(whole[0].created_by) : undefined}
              >
                {g.entries.map(row)}
              </SaveGroup>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

/**
 * RESET ALL SCORES (no filters) or VOID ALL SHOWN (with filters): voids every
 * live entry the ledger is showing, after typing RESET to confirm. The undo
 * stays on screen afterwards, and works until those entries are changed.
 */
function ResetControl({
  liveIds,
  total,
  scope,
}: {
  liveIds: string[];
  total: number;
  /** What the filters cover, in words; null when nothing is filtered. */
  scope: string | null;
}) {
  const action = useAction();
  const [last, setLast] = useState<{ stamp: string; changed: number } | null>(null);

  const reset = async () => {
    const what = scope
      ? `all ${liveIds.length} live entries for ${scope} (${signed(total)})`
      : `EVERY live entry (${liveIds.length}, ${signed(total)} in total). Every team goes back to 0`;
    const typed = window.prompt(
      `This voids ${what}. They stay in the ledger and can be restored.

Type RESET to confirm.`
    );
    if (typed?.trim().toUpperCase() !== "RESET") return;
    const res = await action.run(() => voidEntries(liveIds));
    if (res.ok) setLast(res.data);
  };

  const undo = async () => {
    if (!last) return;
    const res = await action.run(() => undoReset(last.stamp));
    if (res.ok) setLast(null);
  };

  return (
    <div className="mb-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-void p-3 ring-2 ring-hairline ring-inset">
        <p className="text-xs leading-relaxed text-dust">
          {scope ? (
            <>Void everything shown: <span className="text-bone">{scope}</span>.</>
          ) : (
            <>Start every team back at 0. Nothing is deleted.</>
          )}
        </p>
        <PixelButton
          size="sm"
          variant="danger"
          onClick={reset}
          loading={action.pending}
          disabled={liveIds.length === 0}
        >
          {scope ? `VOID ALL SHOWN (${liveIds.length})` : "RESET ALL SCORES"}
        </PixelButton>
      </div>
      {last && (
        <Notice tone="warn" onDismiss={() => setLast(null)}>
          Voided {last.changed} entr{last.changed === 1 ? "y" : "ies"}.{" "}
          <button onClick={undo} className="font-pixel ml-1 text-[9px] text-bone underline hover:text-signal">
            UNDO
          </button>
        </Notice>
      )}
      {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}
    </div>
  );
}

/** One save: a header with the whole save's totals and its void button. */
function SaveGroup({
  batchId,
  whole,
  shown,
  by,
  children,
}: {
  batchId: string;
  whole: VoPointsEntry[];
  shown: VoPointsEntry[];
  by?: string;
  children: React.ReactNode;
}) {
  const action = useAction();
  const [open, setOpen] = useState(false);

  const live = whole.filter((e) => !e.voided);
  const allVoid = live.length === 0;
  const total = live.reduce((sum, e) => sum + e.amount, 0);
  const teamCount = new Set(whole.map((e) => e.team_id)).size;
  const filtered = shown.length < whole.length;

  const voidAll = () => {
    if (!window.confirm(`Void all ${live.length} entries from this save (${signed(total)} across ${teamCount} team${teamCount > 1 ? "s" : ""})? They stay in the ledger and stop counting.`)) {
      return;
    }
    action.run(() => setBatchVoided(batchId, true));
  };
  const restoreAll = () => action.run(() => setBatchVoided(batchId, false));

  return (
    <li className="py-3">
      <div className={cn("flex flex-wrap items-center gap-x-4 gap-y-2 bg-void p-3 ring-2 ring-inset", allVoid ? "ring-hairline opacity-60" : "ring-signal-deep")}>
        <button
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
        >
          <span className="font-pixel w-4 shrink-0 text-xs leading-none text-signal" aria-hidden>
            {open ? "v" : ">"}
          </span>
          <span className="min-w-0">
            <span className="font-pixel block text-[10px] leading-[1.6] text-bone">
              SAVE &middot; {whole.length} ENTRIES &middot;{" "}
              <span className={cn(allVoid ? "text-dust line-through" : total < 0 ? "text-[#F07050]" : "text-signal")}>
                {signed(allVoid ? whole.reduce((s, e) => s + e.amount, 0) : total)}
              </span>
            </span>
            <span className="mt-1 block text-xs text-dust">
              {formatWhen(whole[whole.length - 1].created_at)} &middot; {teamCount} team{teamCount > 1 ? "s" : ""}
              {by && <> &middot; by {by}</>}
              {allVoid && <span className="font-pixel ml-2 text-[8px] text-[#F07050]">ALL VOID</span>}
              {!allVoid && live.length < whole.length && (
                <span className="font-pixel ml-2 text-[8px] text-[#F2C14E]">{whole.length - live.length} VOID</span>
              )}
              {filtered && <span className="ml-2">({shown.length} match the filters)</span>}
            </span>
          </span>
        </button>
        <span className="flex shrink-0 gap-2">
          {live.length < whole.length && (
            <PixelButton size="sm" variant="outline" onClick={restoreAll} loading={action.pending}>
              RESTORE SAVE
            </PixelButton>
          )}
          {!allVoid && (
            <PixelButton size="sm" variant="danger" onClick={voidAll} loading={action.pending}>
              VOID SAVE
            </PixelButton>
          )}
        </span>
      </div>
      {action.error && (
        <div className="mt-2">
          <Notice onDismiss={action.clearError}>{action.error}</Notice>
        </div>
      )}
      {open && <ul className="mt-1 ml-4 divide-y-2 divide-hairline border-l-4 border-hairline pl-3">{children}</ul>}
    </li>
  );
}

function LedgerRow({
  entry,
  team,
  label,
  by,
}: {
  entry: VoPointsEntry;
  team?: VoTeam;
  label: string;
  by?: string;
}) {
  const action = useAction();
  const [editing, setEditing] = useState(false);
  const [amount, setAmount] = useState(String(entry.amount));
  const [block, setBlock] = useState<PointsBlock>(entry.block);
  const [note, setNote] = useState(entry.note ?? "");

  const save = async () => {
    const res = await action.run(() =>
      editPoints(entry.id, { amount: Number(amount), block, note: note.trim() || null })
    );
    if (res.ok) setEditing(false);
  };

  const toggleVoid = () => {
    if (!entry.voided && !window.confirm(`Void ${signed(entry.amount)} for ${team?.name ?? "this team"}? It stops counting but stays in the ledger.`)) {
      return;
    }
    action.run(() => setPointsVoided(entry.id, !entry.voided));
  };

  return (
    <li className={cn("py-3", entry.voided && "opacity-60")}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span
          className={cn(
            "font-pixel w-12 shrink-0 text-xs leading-none",
            entry.voided ? "text-dust line-through" : entry.amount < 0 ? "text-[#F07050]" : "text-signal"
          )}
        >
          {signed(entry.amount)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 text-sm text-bone">
            {team && <TeamSwatch color={team.color} />}
            <span className="shrink-0">{team?.name ?? "Removed team"}</span>
            <span className={cn("truncate text-dust", entry.voided && "line-through")}>&middot; {label}</span>
          </span>
          <span className="mt-1 block text-xs text-dust">
            {formatWhen(entry.created_at)} &middot; {POINTS_BLOCKS.find((b) => b.key === entry.block)?.label}
            {by && <> &middot; by {by}</>}
            {entry.voided && <span className="font-pixel ml-2 text-[8px] text-[#F07050]">VOID</span>}
          </span>
        </span>
        <span className="flex shrink-0 gap-2">
          <PixelButton size="sm" variant="ghost" onClick={() => setEditing(!editing)}>
            {editing ? "CANCEL" : "EDIT"}
          </PixelButton>
          <PixelButton size="sm" variant={entry.voided ? "outline" : "ghost"} onClick={toggleVoid} loading={action.pending && !editing}>
            {entry.voided ? "RESTORE" : "VOID"}
          </PixelButton>
        </span>
      </div>

      {editing && (
        <div className="mt-3 grid gap-3 bg-void p-3 ring-2 ring-hairline ring-inset sm:grid-cols-[6rem_10rem_1fr_auto] sm:items-end">
          <PixelInput aria-label="Points" type="number" inputMode="numeric" step={1} value={amount} onChange={(e) => setAmount(e.target.value)} />
          <PixelSelect aria-label="Block" value={block} onChange={(e) => setBlock(e.target.value as PointsBlock)}>
            {POINTS_BLOCKS.map((b) => (
              <option key={b.key} value={b.key}>
                {b.label}
              </option>
            ))}
          </PixelSelect>
          <PixelInput aria-label="Note" value={note} maxLength={200} placeholder="Note" onChange={(e) => setNote(e.target.value)} />
          <PixelButton size="sm" onClick={save} loading={action.pending}>
            SAVE
          </PixelButton>
        </div>
      )}
      {action.error && (
        <div className="mt-2">
          <Notice onDismiss={action.clearError}>{action.error}</Notice>
        </div>
      )}
    </li>
  );
}
