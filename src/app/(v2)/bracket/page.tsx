"use client";

// ============================================
// /bracket — Finals Day, live
// ============================================

import { StandingsTabs } from "@/components/v2/standings-tabs";
import { useLive } from "@/lib/vo/live";
import { BRACKET } from "@/lib/vo/queries";
import { BracketView } from "@/components/v2/bracket/bracket-view";
import { LoadingBlock, PageHeading } from "@/components/v2/ui";

export default function BracketPage() {
  const { data } = useLive(BRACKET.key, BRACKET.tables, BRACKET.fetch);
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <StandingsTabs />
      <PageHeading kicker="SATURDAY" title="FINALS DAY" />
      {data ? <BracketView data={data} /> : <LoadingBlock />}
    </div>
  );
}
