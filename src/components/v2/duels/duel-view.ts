// ============================================
// duelView — one duel, worked out from the DUELS query
// ============================================

import { isComplete, playOrder } from "@/lib/vo/draft";
import { lineupPhase, type LineupPhase } from "@/lib/vo/duels";
import type { DuelsData, TeamWithPlayers } from "@/lib/vo/queries";
import type { VoDraft, VoLineup, VoMatch, VoSwapToken } from "@/lib/vo/types";

export interface DuelView {
  match: VoMatch;
  draft: VoDraft | null;
  /** High seed first once there's a draft; the match's order before that. */
  sides: [TeamWithPlayers | undefined, TeamWithPlayers | undefined];
  /** The five games in play order, once the draft has them. */
  games: { id: string; name: string; game: number }[];
  draftDone: boolean;
  phase: LineupPhase;
  /** A side's lineup, if this viewer may see it. */
  lineup: (teamId: string | undefined) => VoLineup | undefined;
  /** The higher seed's swap token, once revealed. */
  token: VoSwapToken | undefined;
  /** The draw spin that made this pair, if it was drawn live. */
  drawSpinId: string | null;
}

export function duelView(data: DuelsData, match: VoMatch): DuelView {
  const draft = data.drafts.get(match.id) ?? null;
  const team = (id: string | null | undefined) => data.teams.find((t) => t.id === id);
  const sides: DuelView["sides"] = draft
    ? [team(draft.high_seed_team_id), team(draft.low_seed_team_id)]
    : [team(match.team_a_id), team(match.team_b_id)];
  const draftDone = !!draft && isComplete(draft.steps);
  const games = draft
    ? playOrder(draft.steps).map((g) => ({ id: g.gameId, game: g.game, name: data.games.find((x) => x.id === g.gameId)?.name ?? g.gameId }))
    : [];
  const result = (match.result ?? {}) as { drawSpinId?: unknown };
  return {
    match,
    draft,
    sides,
    games,
    draftDone,
    phase: draft ? lineupPhase(draft, draftDone) : "drafting",
    lineup: (teamId) => (draft && teamId ? data.lineups.find((l) => l.draft_id === draft.id && l.team_id === teamId) : undefined),
    token: draft ? data.tokens.find((t) => t.draft_id === draft.id && t.team_id === draft.high_seed_team_id) : undefined,
    drawSpinId: typeof result.drawSpinId === "string" ? result.drawSpinId : null,
  };
}

export const PHASE_LABEL: Record<LineupPhase, string> = {
  drafting: "DRAFTING",
  building: "LINEUPS HIDDEN",
  revealed: "LINEUPS REVEALED",
  locked: "LINEUPS LOCKED",
};
