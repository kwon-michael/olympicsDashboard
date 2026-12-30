// ============================================
// MatchRow — one match on a list: the teams, the score, where it's at
// ============================================

import type { ReactNode } from "react";
import { TeamSwatch } from "@/components/v2/ui";
import { formatWhen } from "@/lib/vo/format";
import type { MatchBlock, MatchStatus, VoMatch, VoTeam } from "@/lib/vo/types";
import { cn } from "@/lib/utils";

export const BLOCK_NAMES: Record<MatchBlock, string> = {
  block1: "BLOCK 1: MAIN GAMES",
  block2: "BLOCK 3: SQUAD GAMES",
  duel: "BLOCK 2: DUELS",
  finals: "FINALS DAY",
};

export const STATUS_LABEL: Record<MatchStatus, string> = {
  scheduled: "SCHEDULED",
  drafting: "DRAFTING",
  ready: "READY",
  live: "LIVE",
  final: "FINAL",
  cancelled: "CANCELLED",
};

export function StatusChip({ status }: { status: MatchStatus }) {
  return (
    <span
      className={cn(
        "font-pixel inline-block px-2 py-1.5 text-[7px] leading-none ring-2 ring-inset",
        status === "live" && "bg-[#E4572E] text-void ring-[#E4572E]",
        status === "drafting" && "bg-signal text-void ring-signal",
        status === "final" && "text-bone ring-bone",
        (status === "scheduled" || status === "ready") && "text-dust ring-hairline",
        status === "cancelled" && "text-dust/60 ring-hairline line-through"
      )}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}

export function MatchRow({
  match,
  teamById,
  children,
}: {
  match: VoMatch;
  teamById: Map<string, VoTeam>;
  /** Links or controls, shown at the end of the row. */
  children?: ReactNode;
}) {
  const side = (id: string | null, score: number | null) => {
    const t = id ? teamById.get(id) : undefined;
    const won = !!id && match.winner_team_id === id;
    return (
      <div className="flex min-w-0 items-center gap-2">
        <TeamSwatch color={t?.color ?? "#1D1710"} />
        <span className={cn("min-w-0 truncate text-sm", won ? "text-signal" : "text-bone")}>{t?.name ?? "TBD"}</span>
        {score !== null && <span className={cn("font-pixel ml-auto text-xs", won ? "text-signal" : "text-dust")}>{score}</span>}
      </div>
    );
  };
  return (
    <div className={cn("flex flex-col gap-3 bg-panel px-4 py-3 sm:flex-row sm:items-center", match.status === "cancelled" && "opacity-60")}>
      <div className="flex shrink-0 items-center gap-3 sm:w-40 sm:flex-col sm:items-start sm:gap-1.5">
        <span className="font-pixel text-[8px] leading-none text-dust">ROUND {match.round}</span>
        <StatusChip status={match.status} />
        {match.scheduled_at && <span className="text-xs text-dust">{formatWhen(match.scheduled_at)}</span>}
      </div>
      <div className="grid min-w-0 flex-1 gap-1.5">
        {side(match.team_a_id, match.score_a)}
        {side(match.team_b_id, match.score_b)}
      </div>
      {children && <div className="flex shrink-0 flex-wrap gap-2">{children}</div>}
    </div>
  );
}
