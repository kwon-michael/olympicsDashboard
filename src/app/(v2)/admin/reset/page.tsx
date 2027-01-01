"use client";

// ============================================
// /admin/reset — save points: save the event, and put it back later
// ============================================

import { ResetAdmin } from "@/components/v2/admin/reset-admin";
import { PageHeading } from "@/components/v2/ui";

export default function AdminResetPage() {
  return (
    <>
      <PageHeading kicker="CONTROL PANEL" title="RESET" />
      <ResetAdmin />
    </>
  );
}
