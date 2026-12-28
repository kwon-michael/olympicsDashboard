"use client";

// ============================================
// /matches — every match, live
// ============================================
// Public. Grouped by block, then round. A match with a draft links to its
// board, where anyone can watch the picks, bans and spins as they happen.

import { StandingsTabs } from "@/components/v2/standings-tabs";
import { useMemo } from "react";
import Link from "next/link";
import { useLive } from "@/lib/vo/live";
import { MATCHES } from "@/lib/vo/queries";
import { BLOCK_NAMES, MatchRow } from "@/components/v2/match-row";
import { EmptyState, LoadingBlock, Notice, PageHeading } from "@/components/v2/ui";
import type { MatchBlock } from "@/lib/vo/types";

const ORDER: MatchBlock[] = ["block1", "block2", "duel", "finals"];

export default function MatchesPage() {
  const { data, isLoading, error } = useLive(MATCHES.key, MATCHES.tables, MATCHES.fetch);
  const teamById = useMemo(() => new Map((data?.teams ?? []).map((t) => [t.id, t])), [data]);
  const groups = ORDER.map((block) => ({
    block,
    // Cancelled matches drop off the public list; the cancel is in the audit log.
    matches: (data?.matches ?? []).filter((m) => m.block === block && m.status !== "cancelled"),
  })).filter((g) => g.matches.length > 0);

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <StandingsTabs />
      <PageHeading kicker="SCHEDULE AND RESULTS" title="MATCHES" />

      {error && <Notice>Couldn&apos;t load the matches. Retrying when the connection comes back.</Notice>}
      {isLoading && <LoadingBlock />}
      {data && groups.length === 0 && (
        <EmptyState sprite="swords" title="NO MATCHES YET">
          Nothing on the schedule yet. Check back soon.
        </EmptyState>
      )}

      <div className="space-y-8">
        {groups.map((g) => (
          <section key={g.block}>
            <h2 className="font-pixel mb-3 text-[10px] leading-none text-dust sm:text-xs">{BLOCK_NAMES[g.block]}</h2>
            <div className="pixel-box m-1 grid gap-1 bg-hairline">
              {g.matches.map((m) => {
                const draft = data!.drafts.get(m.id);
                return (
                  <MatchRow key={m.id} match={m} teamById={teamById}>
                    {draft && (
                      <Link
                        href={`/draft/${draft.id}`}
                        className="pixel-press font-pixel bg-void px-3 py-2.5 text-[10px] leading-none text-signal ring-2 ring-inset ring-signal hover:bg-signal hover:text-void"
                      >
                        {draft.status === "in_progress" ? "WATCH DRAFT" : "DRAFT"}
                      </Link>
                    )}
                  </MatchRow>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
