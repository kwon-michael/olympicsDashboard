"use client";

// ============================================
// /admin/schedule — who plays whom and when, and who manages each team
// ============================================

import { ScheduleAdmin } from "@/components/v2/admin/schedule-admin";
import { PageHeading } from "@/components/v2/ui";

export default function AdminSchedulePage() {
  return (
    <>
      <PageHeading kicker="CONTROL PANEL" title="SCHEDULE" />
      <ScheduleAdmin />
    </>
  );
}
