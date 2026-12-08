"use client";

// ============================================
// /leaderboard — the live standings
// ============================================
// Public. Each team's total and its points per block, recomputed from the
// ledger every time an entry is added, edited or voided, on every screen at
// once. Pressing a team opens its ledger: every entry, when, how much and why,
// voided ones included (struck through, not counted).
//
// Ties are shown as ties: level teams share a rank. Breaking them is the
// admin's job when seeds are locked, not the board's.

import { useMemo, useState } from "react";
import Link from "next/link";
import { useAppStore } from "@/lib/store";
import { LoadingBlock, Notice, PageHeading, TeamSwatch } from "@/components/v2/ui";
import { useLive } from "@/lib/vo/live";
import { LEDGER } from "@/lib/vo/queries";
import { computeStandings, describeEntry, signed, type StandingRow } from "@/lib/vo/points";
import { formatWhen } from "@/lib/vo/format";
import { POINTS_BLOCKS, type VoPointsEntry } from "@/lib/vo/types";
import { cn } from "@/lib/utils";

const BLOCK_SHORT: Record<string, string> = {
  block1: "B1",
  block2: "B2",
  block3: "B3",
  conduct: "CON",
};

export default function LeaderboardPage() {
  const { data, isLoading, error } = useLive(LEDGER.key, LEDGER.tables, LEDGER.fetch);
  const [open, setOpen] = useState<string | null>(null);
  const isAdmin = useAppStore((s) => s.user?.role === "admin");

  const standings = useMemo(
    () => (data ? computeStandings(data.teams, data.entries) : []),
    [data]
  );
  const labels = useMemo(
    () => new Map((data?.earners ?? []).map((e) => [e.key, e.label])),
    [data]
  );

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <PageHeading kicker="LIVE STANDINGS" title="LEADERBOARD">
        Points from every block, updated the moment they&apos;re entered.
        Press a team to see where its points came from.
      </PageHeading>

      {/* Admins only: the way to the points form, from the page it feeds. */}
      {isAdmin && (
        <div className="mb-6">
          <Link
            href="/admin/points"
            className="pixel-press pixel-drop font-pixel inline-flex items-center gap-2 bg-signal px-5 py-3.5 text-[11px] leading-none text-void hover:bg-signal-bright sm:text-xs"
          >
            + ADD POINTS
          </Link>
        </div>
      )}

      {error && <Notice>Couldn&apos;t load the standings. Retrying when the connection comes back.</Notice>}
      {isLoading && <LoadingBlock />}
      {data && standings.length === 0 && (
        <Notice tone="info">No teams yet. The standings appear here once teams are set up.</Notice>
      )}

      {standings.length > 0 && (
        <div className="pixel-box m-1 bg-panel">
          {/* Column heads. The per-block columns are desktop-only; on a phone
              they're inside each team's ledger instead. */}
          <div className="font-pixel grid grid-cols-[3rem_1fr_5rem] items-center gap-2 border-b-4 border-hairline px-4 py-3 text-[9px] leading-none text-dust sm:grid-cols-[3rem_1fr_repeat(4,3.5rem)_5rem]">
            <span>#</span>
            <span>TEAM</span>
            {POINTS_BLOCKS.map((b) => (
              <span key={b.key} className="hidden text-right sm:block" title={b.label}>
                {BLOCK_SHORT[b.key]}
              </span>
            ))}
            <span className="text-right">PTS</span>
          </div>

          <ol>
            {standings.map((row) => (
              <StandingItem
                key={row.team.id}
                row={row}
                open={open === row.team.id}
                onToggle={() => setOpen(open === row.team.id ? null : row.team.id)}
                entries={data!.entries.filter((e) => e.team_id === row.team.id)}
                labels={labels}
              />
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

function StandingItem({
  row,
  open,
  onToggle,
  entries,
  labels,
}: {
  row: StandingRow;
  open: boolean;
  onToggle: () => void;
  entries: VoPointsEntry[];
  labels: Map<string, string>;
}) {
  const panelId = `ledger-${row.team.id}`;
  return (
    <li className="border-b-4 border-hairline last:border-b-0">
      <button
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={panelId}
        className={cn(
          "grid w-full grid-cols-[3rem_1fr_5rem] items-center gap-2 px-4 py-4 text-left hover:bg-hairline/60 sm:grid-cols-[3rem_1fr_repeat(4,3.5rem)_5rem]",
          open && "bg-hairline/60"
        )}
      >
        <span className="font-pixel text-sm leading-none text-bone sm:text-base">
          {row.rank}
          {row.tied && <span className="ml-1 text-[8px] text-[#F2C14E]">T</span>}
        </span>
        <span className="flex min-w-0 items-center gap-3">
          <TeamSwatch color={row.team.color} className="h-4 w-4" />
          <span className="font-pixel truncate text-[10px] leading-[1.4] text-bone uppercase sm:text-xs">
            {row.team.name}
          </span>
        </span>
        {POINTS_BLOCKS.map((b) => (
          <span key={b.key} className="hidden text-right text-sm text-dust tabular-nums sm:block">
            {row.byBlock[b.key]}
          </span>
        ))}
        <span className="font-pixel text-right text-base leading-none text-signal sm:text-lg">
          {row.total}
        </span>
      </button>

      {open && (
        <div id={panelId} className="bg-void px-4 pt-2 pb-5">
          {/* The block split, for phones where the columns are hidden. */}
          <dl className="mb-4 grid grid-cols-4 gap-1 sm:hidden">
            {POINTS_BLOCKS.map((b) => (
              <div key={b.key} className="bg-panel py-2 text-center ring-2 ring-hairline ring-inset">
                <dd className="font-pixel text-xs leading-none text-bone">{row.byBlock[b.key]}</dd>
                <dt className="font-pixel mt-1.5 text-[7px] leading-none text-dust">{BLOCK_SHORT[b.key]}</dt>
              </div>
            ))}
          </dl>

          {entries.length === 0 ? (
            <p className="py-2 text-sm text-dust">No points yet.</p>
          ) : (
            <ul className="divide-y-2 divide-hairline">
              {entries.map((e) => (
                <li
                  key={e.id}
                  className={cn("flex items-baseline justify-between gap-4 py-2.5 text-sm", e.voided && "opacity-50")}
                >
                  <span className="min-w-0">
                    <span className={cn("block text-bone", e.voided && "line-through")}>
                      {describeEntry(e, labels)}
                    </span>
                    <span className="mt-0.5 block text-xs text-dust">
                      {formatWhen(e.created_at)} &middot; {POINTS_BLOCKS.find((b) => b.key === e.block)?.label}
                      {e.voided && <span className="font-pixel ml-2 text-[8px] text-[#F07050]">VOID</span>}
                    </span>
                  </span>
                  <span
                    className={cn(
                      "font-pixel shrink-0 text-xs leading-none",
                      e.voided ? "text-dust line-through" : e.amount < 0 ? "text-[#F07050]" : "text-signal"
                    )}
                  >
                    {signed(e.amount)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </li>
  );
}
