"use client";

// ============================================
// CaptainDuel — a captain's duel lineup, on /captain
// ============================================
// Shows once this team's duel draft has its five games: the lineup builder
// until the reveal, then the locked duel card.

import { useDuels } from "@/components/v2/duels/use-duels";
import { DuelCard } from "@/components/v2/duels/duel-card";
import { LineupBuilder } from "@/components/v2/duels/lineup-builder";
import { Panel } from "@/components/v2/ui";
import type { TeamWithPlayers } from "@/lib/vo/queries";

export function CaptainDuel({ team, isAdmin }: { team: TeamWithPlayers; isAdmin: boolean }) {
  const { views } = useDuels();
  const view = views.find((v) => v.sides.some((t) => t?.id === team.id) && v.draftDone);
  if (!view?.draft) return null;

  // Fresh players from the same query, so the builder sees the full roster.
  const me = view.sides.find((t) => t?.id === team.id) ?? team;
  const submitted = !!view.lineup(team.id)?.submitted_at;
  const needsYou = view.phase === "building" && !submitted;

  return (
    <div id="lineup" className="flex flex-col gap-4">
      {view.phase === "building" && (
        <Panel title={submitted ? "DUEL LINEUP: SUBMITTED" : "YOUR TURN: DUEL LINEUP"} edge={needsYou ? "#16BA9F" : team.color}>
          <LineupBuilder view={view} team={me} isAdmin={isAdmin} />
        </Panel>
      )}
      {view.phase !== "building" && <DuelCard view={view} title="YOUR DUEL" />}
    </div>
  );
}
