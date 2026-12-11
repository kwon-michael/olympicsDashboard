"use client";

// ============================================
// CaptainDuel — a captain's duel lineup and swap, on /captain
// ============================================
// Shows once this team's duel draft has its five games: the lineup builder
// until the reveal, then the duel card, plus the swap while it's available.

import { useDuels } from "@/components/v2/duels/use-duels";
import { DuelCard } from "@/components/v2/duels/duel-card";
import { LineupBuilder, SwapPanel } from "@/components/v2/duels/lineup-builder";
import { Panel } from "@/components/v2/ui";
import type { TeamWithPlayers } from "@/lib/vo/queries";

export function CaptainDuel({ team, isAdmin }: { team: TeamWithPlayers; isAdmin: boolean }) {
  const { views } = useDuels();
  const view = views.find((v) => v.sides.some((t) => t?.id === team.id) && v.draftDone);
  if (!view?.draft) return null;

  // Fresh players from the same query, so the builder sees the full roster.
  const me = view.sides.find((t) => t?.id === team.id) ?? team;
  const submitted = !!view.lineup(team.id)?.submitted_at;
  const swapOpen =
    view.draft.high_seed_team_id === team.id &&
    view.phase === "revealed" &&
    view.draft.swap_window_open &&
    !!view.token &&
    !view.token.used;
  const needsYou = (view.phase === "building" && !submitted) || swapOpen;

  return (
    <div id="lineup" className="space-y-4">
      {view.phase === "building" && (
        <Panel title={submitted ? "DUEL LINEUP: SUBMITTED" : "YOUR TURN: DUEL LINEUP"} edge={needsYou ? "#16BA9F" : team.color}>
          <LineupBuilder view={view} team={me} isAdmin={isAdmin} />
        </Panel>
      )}
      {view.phase !== "building" && <DuelCard view={view} title="YOUR DUEL" />}
      {view.phase === "revealed" && view.draft.high_seed_team_id === team.id && view.token && (
        <Panel title={swapOpen ? "YOUR TURN: SWAP" : "SWAP"} edge={swapOpen ? "#16BA9F" : team.color}>
          <SwapPanel view={view} team={me} />
        </Panel>
      )}
    </div>
  );
}
