"use client";

// ============================================
// CaptainMatches — a captain's matches, and whether one needs them now
// ============================================
// The top of the captain's screen. Any draft waiting on this team (its ban or
// pick, its secret choice, a spin it may press) is flagged YOUR TURN and links
// straight to the board, which is where the move is made.

import Link from "next/link";
import { useLive, rows } from "@/lib/vo/live";
import { conditionMet, currentStep } from "@/lib/vo/draft";
import { matchLabel, readResult } from "@/lib/vo/results";
import type { VoDraft, VoDraftSecret, VoDraftTemplate, VoMatch, VoTeam } from "@/lib/vo/types";
import { StatusChip } from "@/components/v2/match-row";
import { LoadingBlock, Panel } from "@/components/v2/ui";
import { cn } from "@/lib/utils";

interface Data {
  matches: VoMatch[];
  drafts: Map<string, VoDraft>;
  templates: Map<string, VoDraftTemplate>;
  secrets: VoDraftSecret[];
  teams: Map<string, VoTeam>;
}

export function CaptainMatches({ team }: { team: VoTeam }) {
  const { data, isLoading } = useLive(
    ["captain-matches", team.id],
    ["vo_matches", "vo_drafts", "vo_draft_secrets", "vo_draft_templates", "vo_teams"],
    async (s): Promise<Data> => {
      const matches = await s
        .from("vo_matches")
        .select("*")
        .or(`team_a_id.eq.${team.id},team_b_id.eq.${team.id}`)
        .neq("status", "cancelled")
        .order("block")
        .order("round")
        .then(rows<VoMatch[]>);
      const ids = matches.map((m) => m.id);
      const [drafts, templates, teams] = await Promise.all([
        ids.length ? s.from("vo_drafts").select("*").in("match_id", ids).then(rows<VoDraft[]>) : Promise.resolve([]),
        s.from("vo_draft_templates").select("*").then(rows<VoDraftTemplate[]>),
        s.from("vo_teams").select("*").then(rows<VoTeam[]>),
      ]);
      const draftIds = drafts.map((d) => d.id);
      // Only this team's own hidden choices come back (RLS).
      const secrets = draftIds.length
        ? await s.from("vo_draft_secrets").select("*").in("draft_id", draftIds).then(rows<VoDraftSecret[]>)
        : [];
      return {
        matches,
        drafts: new Map(drafts.map((d) => [d.match_id, d])),
        templates: new Map(templates.map((t) => [t.id, t])),
        secrets,
        teams: new Map(teams.map((t) => [t.id, t])),
      };
    }
  );

  if (isLoading || !data) return <LoadingBlock />;

  const yourTurn = (m: VoMatch): string | null => {
    const d = data.drafts.get(m.id);
    if (!d || d.status !== "in_progress") return null;
    const step = currentStep(d);
    if (!step) return null;
    if ((step.type === "ban" || step.type === "pick") && step.acting_team_id === team.id) {
      return step.type === "ban" ? "BAN A GAME" : `PICK GAME ${step.game}`;
    }
    if (step.type === "agree") {
      const mine = data.secrets.some((x) => x.draft_id === d.id && x.step_index === step.index && x.team_id === team.id);
      return mine ? null : "CHOOSE IN SECRET";
    }
    if (step.type === "random" && data.templates.get(d.template_id)?.options?.captainCanSpin) {
      return conditionMet(step, readResult(m.result).games ?? []) === "yes" ? `OPEN GAME ${step.game}` : null;
    }
    return null;
  };

  const turns = data.matches.filter((m) => yourTurn(m));

  return (
    <>
      <Panel title="YOUR TURN?" edge={turns.length ? "#16BA9F" : team.color}>
        {turns.length === 0 ? (
          <>
            <p className="font-pixel text-[9px] leading-[1.8] text-dust">NOTHING TO DO RIGHT NOW</p>
          </>
        ) : (
          <div className="space-y-3">
            {turns.map((m) => (
              <Link
                key={m.id}
                href={`/draft/${data.drafts.get(m.id)!.id}`}
                className="pixel-press pixel-drop font-pixel flex items-center justify-between gap-3 bg-signal px-4 py-5 text-xs leading-relaxed text-void hover:bg-signal-bright sm:text-sm"
              >
                <span>
                  {yourTurn(m)}
                  <span className="block text-[9px] opacity-80">{matchLabel(m).toUpperCase()}</span>
                </span>
                <span aria-hidden>&gt;</span>
              </Link>
            ))}
          </div>
        )}
      </Panel>

      <Panel title="YOUR MATCHES">
        {data.matches.length === 0 ? (
          <p className="text-sm text-dust">No matches yet.</p>
        ) : (
          <ul className="space-y-2">
            {data.matches.map((m) => {
              const opponent = data.teams.get((m.team_a_id === team.id ? m.team_b_id : m.team_a_id) ?? "");
              const draft = data.drafts.get(m.id);
              return (
                <li key={m.id} className={cn("flex flex-wrap items-center gap-3 bg-void px-3 py-3 ring-2 ring-inset ring-hairline")}>
                  <div className="min-w-0 flex-1">
                    <p className="font-pixel text-[8px] leading-none text-dust">{matchLabel(m).toUpperCase()}</p>
                    <p className="mt-1.5 text-sm text-bone">vs {opponent?.name ?? "TBD"}</p>
                  </div>
                  <StatusChip status={m.status} />
                  {draft && (
                    <Link href={`/draft/${draft.id}`} className="font-pixel -my-2 px-2 py-4 text-[10px] text-signal hover:underline">
                      DRAFT &gt;
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </>
  );
}
