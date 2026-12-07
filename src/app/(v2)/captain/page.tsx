"use client";

// ============================================
// /captain — a captain's own screen
// ============================================
// Phone-first. Shows the team this account captains and, from phase 3 on, the
// one thing that team has to do next: a pick, a ban, a lineup. If the panic
// switch is on it says so before anything else, because every action will be
// refused until it's off.

import { useAppStore } from "@/lib/store";
import { useLive, rows } from "@/lib/vo/live";
import { SETTINGS, type TeamWithPlayers } from "@/lib/vo/queries";
import type { VoPlayer, VoTeam } from "@/lib/vo/types";
import { LoadingBlock, Notice, PageHeading, Panel, TeamSwatch } from "@/components/v2/ui";

export default function CaptainPage() {
  const user = useAppStore((s) => s.user);

  const { data: team, isLoading } = useLive(
    ["captain-team", user?.id ?? ""],
    ["vo_teams", "vo_players"],
    async (supabase): Promise<TeamWithPlayers | null> => {
      const t = await supabase
        .from("vo_teams")
        .select("*")
        .eq("captain_user_id", user!.id)
        .maybeSingle()
        .then(rows<VoTeam | null>);
      if (!t) return null;
      const players = await supabase
        .from("vo_players")
        .select("*")
        .eq("team_id", t.id)
        .order("sort_order")
        .then(rows<VoPlayer[]>);
      return { ...t, players };
    },
    { enabled: !!user }
  );
  const { data: settings } = useLive(SETTINGS.key, SETTINGS.tables, SETTINGS.fetch);

  return (
    <div className="mx-auto max-w-xl px-4 py-8 sm:px-6">
      <PageHeading kicker="CAPTAIN" title={team ? team.name.toUpperCase() : "YOUR TEAM"} />

      {settings?.captains_frozen && (
        <div className="mb-6">
          <Notice tone="warn">
            Captain actions are paused{settings.freeze_reason ? `: ${settings.freeze_reason}` : "."} This
            screen updates on its own when they&apos;re back on.
          </Notice>
        </div>
      )}

      {(!user || isLoading) && <LoadingBlock />}

      {user && !isLoading && !team && (
        <Notice tone="info">
          {user.role === "admin"
            ? "Your account isn't linked to a team. You can act for any team from the control panel, or link yourself to one under SETUP to use this screen."
            : "Your account isn't linked to a team yet. Ask an admin to link it in the control panel."}
        </Notice>
      )}

      {team && (
        <div className="space-y-4">
          <Panel title="YOUR TURN?" edge={team.color}>
            <p className="font-pixel text-[9px] leading-[1.8] text-dust">NOTHING TO DO RIGHT NOW</p>
            <p className="mt-3 text-sm leading-relaxed text-dust">
              When your team has a pick, a ban or a lineup to set, it shows up here
              straight away. No need to refresh.
            </p>
          </Panel>

          <Panel
            title={
              <span className="flex items-center gap-2">
                <TeamSwatch color={team.color} />
                ROSTER
              </span>
            }
          >
            <p className="font-pixel mb-4 flex gap-4 text-[8px] leading-none text-dust">
              <span>
                POOL <span className="text-bone">{team.pool ?? "-"}</span>
              </span>
              <span>
                SEED <span className="text-bone">{team.seed ?? "-"}</span>
              </span>
            </p>
            <ul className="space-y-2 text-sm text-bone">
              {team.players.map((p) => (
                <li key={p.id} className="flex items-center justify-between">
                  {p.name}
                  {p.is_captain && (
                    <span className="font-pixel bg-signal px-1.5 py-1 text-[7px] leading-none text-void">C</span>
                  )}
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      )}
    </div>
  );
}
