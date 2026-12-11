"use client";

// ============================================
// /admin/matches — schedule, draft and score matches
// ============================================

import { MatchesAdmin } from "@/components/v2/admin/matches-admin";
import { PageHeading } from "@/components/v2/ui";

export default function AdminMatchesPage() {
  return (
    <>
      <PageHeading kicker="CONTROL PANEL" title="MATCHES" />
      <MatchesAdmin />
    </>
  );
}
