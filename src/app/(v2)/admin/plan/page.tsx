"use client";

// ============================================
// /admin/plan — running the event: duties, duel calls and the to-do list
// ============================================

import { PlanAdmin } from "@/components/v2/admin/plan-admin";
import { PageHeading } from "@/components/v2/ui";

export default function AdminPlanPage() {
  return (
    <>
      <PageHeading kicker="CONTROL PANEL" title="PLAN" />
      <PlanAdmin />
    </>
  );
}
