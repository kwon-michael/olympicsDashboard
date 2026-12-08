"use client";

// ============================================
// /admin/points — add, correct and void points
// ============================================

import { AddPointsForm } from "@/components/v2/admin/add-points-form";
import { PointsLedger } from "@/components/v2/admin/points-ledger";
import { QuickPoints } from "@/components/v2/admin/quick-points";
import { PageHeading } from "@/components/v2/ui";

export default function AdminPointsPage() {
  return (
    <>
      <PageHeading kicker="CONTROL PANEL" title="POINTS">
        Every point on the leaderboard is an entry here. Entries are never
        deleted: void a mistake and it stays in the ledger, struck through, and
        stops counting.
      </PageHeading>
      <div className="space-y-6">
        <QuickPoints />
        <AddPointsForm />
        <PointsLedger />
      </div>
    </>
  );
}
