"use client";

// ============================================
// /admin — setup: event config, the panic switch, teams and players
// ============================================

import { EventConfigPanel } from "@/components/v2/admin/event-config-panel";
import { PanicSwitch } from "@/components/v2/admin/panic-switch";
import { TeamsEditor } from "@/components/v2/admin/teams-editor";
import { PageHeading } from "@/components/v2/ui";

export default function AdminSetupPage() {
  return (
    <>
      <PageHeading kicker="CONTROL PANEL" title="SETUP">
        Teams, players, captains and the event switches. Every change here is
        live on every screen as soon as it saves, and every change is logged.
      </PageHeading>
      <div className="grid gap-4 lg:grid-cols-2">
        <EventConfigPanel />
        <PanicSwitch />
      </div>
      <div className="mt-6">
        <TeamsEditor />
      </div>
    </>
  );
}
