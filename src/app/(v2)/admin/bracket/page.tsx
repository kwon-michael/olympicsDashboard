"use client";

// ============================================
// /admin/bracket — seed Finals Day and enter its results
// ============================================

import { useLive } from "@/lib/vo/live";
import { BRACKET } from "@/lib/vo/queries";
import { readInputs } from "@/lib/vo/bracket";
import { BracketView } from "@/components/v2/bracket/bracket-view";
import { SeedingPanel } from "@/components/v2/bracket/seeding-panel";
import { LoadingBlock, PageHeading } from "@/components/v2/ui";

export default function AdminBracketPage() {
  const { data } = useLive(BRACKET.key, BRACKET.tables, BRACKET.fetch);
  return (
    <>
      <PageHeading kicker="CONTROL PANEL" title="BRACKET" />
      {!data ? (
        <LoadingBlock />
      ) : (
        <div className="space-y-8">
          <div className="max-w-xl">
            <SeedingPanel key={JSON.stringify(readInputs(data.nodes).seeds)} data={data} />
          </div>
          <BracketView data={data} admin />
        </div>
      )}
    </>
  );
}
