"use client";

// ============================================
// Quick entry — points for a whole block in a few taps
// ============================================
// One tab per block. Inside, a grid: what can be earned down the side, the
// teams across the top. Tapping a cell counts one more of that earner for that
// team; the small minus takes one back. Nothing is written while you tap: the
// bar at the bottom adds it all up, and SAVE writes the whole batch as one
// action, so a mis-tap costs nothing and a half-entered night can't leak onto
// the leaderboard.
//
// Taps carry across tabs, so a night's Block 3 duels and its conduct points
// can go in as one batch.

import { useMemo, useState } from "react";
import { addPointsBatch } from "@/lib/vo/actions/points";
import { useLive } from "@/lib/vo/live";
import { LEDGER } from "@/lib/vo/queries";
import { computeStandings, signed, type BatchItem } from "@/lib/vo/points";
import { useAction } from "@/lib/vo/use-action";
import { POINTS_BLOCKS, type PointsBlock, type VoEarner, type VoTeam } from "@/lib/vo/types";
import { LoadingBlock, Notice, Panel, PixelButton, PixelInput, TeamSwatch } from "@/components/v2/ui";
import { cn } from "@/lib/utils";

type Counts = Record<string, number>;
const cellKey = (teamId: string, earnerKey: string) => `${teamId}|${earnerKey}`;

export function QuickPoints() {
  const { data, isLoading } = useLive(LEDGER.key, LEDGER.tables, LEDGER.fetch);
  const action = useAction();
  const [block, setBlock] = useState<PointsBlock>("block1");
  const [counts, setCounts] = useState<Counts>({});
  const [note, setNote] = useState("");
  const [done, setDone] = useState<string | null>(null);

  const earners = useMemo(() => (data?.earners ?? []).filter((e) => e.active), [data]);
  const earnerByKey = useMemo(() => new Map(earners.map((e) => [e.key, e])), [earners]);
  const standings = useMemo(
    () => (data ? computeStandings(data.teams, data.entries) : []),
    [data]
  );
  const blockTotal = (teamId: string, b: PointsBlock) =>
    standings.find((s) => s.team.id === teamId)?.byBlock[b] ?? 0;

  // What's pending, worked out from the taps.
  const items: BatchItem[] = Object.entries(counts)
    .filter(([, n]) => n > 0)
    .map(([k, quantity]) => {
      const [teamId, earnerKey] = k.split("|");
      return { teamId, earnerKey, quantity };
    });
  const pendingFor = (teamId: string) =>
    items
      .filter((i) => i.teamId === teamId)
      .reduce((sum, i) => sum + (earnerByKey.get(i.earnerKey)?.points ?? 0) * i.quantity, 0);
  const pendingInBlock = (b: PointsBlock) =>
    items.filter((i) => earnerByKey.get(i.earnerKey)?.block === b).length;
  const batchTotal = items.reduce(
    (sum, i) => sum + (earnerByKey.get(i.earnerKey)?.points ?? 0) * i.quantity,
    0
  );

  if (isLoading || !data) return <LoadingBlock />;
  if (data.teams.length === 0) {
    return <Notice tone="info">No teams yet. Load the defaults on the SETUP tab first.</Notice>;
  }

  const bump = (teamId: string, earnerKey: string, by: number) =>
    setCounts((c) => {
      const k = cellKey(teamId, earnerKey);
      const n = Math.max(0, (c[k] ?? 0) + by);
      const next = { ...c };
      if (n === 0) delete next[k];
      else next[k] = n;
      return next;
    });

  const save = async () => {
    setDone(null);
    const res = await action.run(() => addPointsBatch(items, note));
    if (res.ok) {
      setDone(`Saved ${res.data.added} entr${res.data.added === 1 ? "y" : "ies"} (${signed(batchTotal)} in total).`);
      setCounts({});
      setNote("");
    }
  };

  const clear = () => {
    if (items.length === 0 || window.confirm("Clear every tap in this batch? Nothing has been saved yet.")) {
      setCounts({});
    }
  };

  const rows = earners.filter((e) => e.block === block);

  return (
    <Panel title="QUICK ENTRY">
      <p className="mb-4 text-sm text-dust">
        Tap a cell once for each time a team earned it. Nothing is saved until you press SAVE.
      </p>

      {/* Block tabs, with how many cells are waiting in each. */}
      <div role="tablist" className="mb-4 flex flex-wrap gap-2">
        {POINTS_BLOCKS.map((b) => {
          const pending = pendingInBlock(b.key);
          return (
            <button
              key={b.key}
              role="tab"
              aria-selected={block === b.key}
              onClick={() => setBlock(b.key)}
              className={cn(
                "font-pixel flex items-center gap-2 px-4 py-3 text-[11px] leading-none ring-2 ring-inset sm:text-xs",
                block === b.key ? "bg-signal text-void ring-signal" : "bg-void text-bone ring-hairline hover:ring-signal"
              )}
            >
              {b.label.toUpperCase()}
              {pending > 0 && (
                <span className={cn("px-1.5 py-1 text-[9px]", block === b.key ? "bg-void text-signal" : "bg-signal text-void")}>
                  {pending}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* The grid. Scrolls sideways on a phone, with the earner column pinned. */}
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-1">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 min-w-[10rem] bg-panel" />
              {data.teams.map((t) => (
                <TeamHead key={t.id} team={t} current={blockTotal(t.id, block)} />
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => (
              <tr key={e.key}>
                <EarnerHead earner={e} />
                {data.teams.map((t) => (
                  <Cell
                    key={t.id}
                    count={counts[cellKey(t.id, e.key)] ?? 0}
                    points={e.points}
                    label={`${e.label} for ${t.name}`}
                    onAdd={() => bump(t.id, e.key, 1)}
                    onRemove={() => bump(t.id, e.key, -1)}
                  />
                ))}
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={data.teams.length + 1} className="py-6 text-center text-sm text-dust">
                  No earners in this block. Use the custom entry below.
                </td>
              </tr>
            )}
          </tbody>
          <tfoot>
            <tr>
              <th className="font-pixel sticky left-0 z-10 bg-panel py-3 pr-2 text-left text-[9px] leading-none text-dust">
                THIS BATCH
              </th>
              {data.teams.map((t) => {
                const p = pendingFor(t.id);
                return (
                  <td
                    key={t.id}
                    className={cn(
                      "font-pixel py-3 text-center text-xs leading-none",
                      p > 0 ? "text-signal" : p < 0 ? "text-[#F07050]" : "text-dust/50"
                    )}
                  >
                    {p === 0 ? "-" : signed(p)}
                  </td>
                );
              })}
            </tr>
          </tfoot>
        </table>
      </div>

      {/* The save bar: sticks to the bottom of the screen while there's a batch. */}
      <div
        className={cn(
          "mt-4 flex flex-col gap-3 border-t-4 border-hairline bg-panel pt-4 sm:flex-row sm:items-center",
          items.length > 0 && "sticky bottom-0 z-20 pb-4"
        )}
      >
        <p className="font-pixel shrink-0 text-[10px] leading-[1.6] text-bone sm:text-[11px]">
          {items.length === 0 ? (
            <span className="text-dust">NOTHING TAPPED YET</span>
          ) : (
            <>
              {items.length} ENTR{items.length === 1 ? "Y" : "IES"} &middot;{" "}
              <span className={batchTotal < 0 ? "text-[#F07050]" : "text-signal"}>{signed(batchTotal)}</span>
            </>
          )}
        </p>
        <PixelInput
          aria-label="Note for every entry in this batch"
          value={note}
          maxLength={150}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Note for all (optional), e.g. Night 1"
          className="sm:flex-1"
        />
        <div className="flex shrink-0 gap-2">
          <PixelButton variant="ghost" onClick={clear} disabled={items.length === 0}>
            CLEAR
          </PixelButton>
          <PixelButton onClick={save} loading={action.pending} disabled={items.length === 0}>
            SAVE ALL
          </PixelButton>
        </div>
      </div>
      <div className="mt-3 space-y-2">
        {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}
        {done && <Notice tone="info" onDismiss={() => setDone(null)}>{done}</Notice>}
      </div>
    </Panel>
  );
}

function TeamHead({ team, current }: { team: VoTeam; current: number }) {
  return (
    <th className="min-w-[5.5rem] px-1 pb-2 align-bottom">
      <span className="flex flex-col items-center gap-1.5">
        <TeamSwatch color={team.color} className="h-4 w-4" />
        <span className="font-pixel text-center text-[9px] leading-[1.4] text-bone uppercase">{team.name}</span>
        {/* What the team already has in this block, for context. */}
        <span className="text-xs font-normal text-dust tabular-nums">{current} pts</span>
      </span>
    </th>
  );
}

function EarnerHead({ earner }: { earner: VoEarner }) {
  return (
    <th className="sticky left-0 z-10 bg-panel py-1 pr-2 text-left align-middle font-normal">
      <span className="block text-sm leading-snug text-bone">{earner.label}</span>
      <span
        className={cn(
          "font-pixel mt-1 block text-[9px] leading-none",
          earner.points < 0 ? "text-[#F07050]" : "text-signal"
        )}
      >
        {signed(earner.points)}
        {earner.per && <span className="text-dust"> / {earner.per}</span>}
      </span>
    </th>
  );
}

function Cell({
  count,
  points,
  label,
  onAdd,
  onRemove,
}: {
  count: number;
  points: number;
  label: string;
  onAdd: () => void;
  onRemove: () => void;
}) {
  const on = count > 0;
  return (
    <td className="p-0">
      <div className="relative">
        <button
          onClick={onAdd}
          aria-label={`Add ${label}${on ? ` (now ${count})` : ""}`}
          className={cn(
            "flex h-14 w-full flex-col items-center justify-center gap-1 ring-2 ring-inset select-none",
            on
              ? points < 0
                ? "bg-[#E4572E] text-void ring-[#E4572E]"
                : "bg-signal text-void ring-signal"
              : "bg-void text-dust/60 ring-hairline hover:text-bone hover:ring-dust"
          )}
        >
          {on ? (
            <>
              <span className="font-pixel text-xs leading-none">x{count}</span>
              <span className="text-[11px] leading-none font-semibold">{signed(points * count)}</span>
            </>
          ) : (
            <span className="font-pixel text-sm leading-none">+</span>
          )}
        </button>
        {on && (
          <button
            onClick={onRemove}
            aria-label={`Take one away: ${label}`}
            className="font-pixel absolute top-0 right-0 flex h-6 w-6 items-center justify-center bg-void text-[10px] leading-none text-bone ring-2 ring-void hover:text-[#F07050]"
          >
            -
          </button>
        )}
      </div>
    </td>
  );
}
