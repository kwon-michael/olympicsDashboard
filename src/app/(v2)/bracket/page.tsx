"use client";

// ============================================
// /bracket — Finals Day, live
// ============================================

import { StandingsPage } from "@/components/v2/standings-page";
import { useLive } from "@/lib/vo/live";
import { BRACKET } from "@/lib/vo/queries";
import { BracketView } from "@/components/v2/bracket/bracket-view";
import { LoadingBlock } from "@/components/v2/ui";

export default function BracketPage() {
  const { data } = useLive(BRACKET.key, BRACKET.tables, BRACKET.fetch);
  return (
    <StandingsPage kicker="SAT · FINALS DAY" title="BRACKET" sub="Double elimination. Lose twice and you're out.">
      {data ? <BracketView data={data} /> : <LoadingBlock />}
    </StandingsPage>
  );
}
