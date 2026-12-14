"use client";

// ============================================
// /captain — a captain's own screen
// ============================================
// Phone-first. Shows the team this account captains and what it has to do
// next. Admins can open it too: it starts on the team they captain (if any),
// and a picker lets them see any team's screen. Admins can act for any team
// anyway, so the picker changes what they're looking at, not what they may do.

import { useState } from "react";
import { useAppStore } from "@/lib/store";
import { useLive } from "@/lib/vo/live";
import { SETTINGS, TEAMS } from "@/lib/vo/queries";
import { LoadingBlock, Notice, PageHeading, Panel, TeamSwatch } from "@/components/v2/ui";
import { CaptainMatches } from "@/components/v2/captain-matches";
import { CaptainDuel } from "@/components/v2/duels/captain-duel";
import { cn } from "@/lib/utils";

export default function CaptainPage() {
  const user = useAppStore((s) => s.user);
  const isAdmin = user?.role === "admin";
  const { data, isLoading } = useLive(TEAMS.key, TEAMS.tables, TEAMS.fetch);
  const { data: settings } = useLive(SETTINGS.key, SETTINGS.tables, SETTINGS.fetch);
  const [picked, setPicked] = useState<string | null>(null);

  const teams = data?.teams ?? [];
  const ownTeam = user ? teams.find((t) => t.captain_user_id === user.id) ?? null : null;
  const team = isAdmin ? teams.find((t) => t.id === picked) ?? ownTeam ?? teams[0] ?? null : ownTeam;

  return (
    <div className="mx-auto max-w-xl px-4 py-8 sm:px-6">
      <PageHeading kicker="CAPTAIN" title={team ? team.name.toUpperCase() : "YOUR TEAM"} />

      {isAdmin && teams.length > 0 && (
        <div className="mb-6 flex flex-wrap gap-2" role="tablist" aria-label="Team">
          {teams.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={team?.id === t.id}
              onClick={() => setPicked(t.id)}
              className={cn(
                "font-pixel flex items-center gap-2 px-3 py-2.5 text-[9px] leading-none ring-2 ring-inset",
                team?.id === t.id ? "bg-signal text-void ring-signal" : "text-bone ring-hairline hover:ring-signal"
              )}
            >
              <TeamSwatch color={t.color} />
              {t.name.toUpperCase()}
              {t.id === ownTeam?.id && <span className="opacity-70">(YOU)</span>}
            </button>
          ))}
        </div>
      )}

      {settings?.captains_frozen && (
        <div className="mb-6">
          <Notice tone="warn">
            Captain actions are paused{settings.freeze_reason ? `: ${settings.freeze_reason}` : "."}
          </Notice>
        </div>
      )}

      {(!user || isLoading) && <LoadingBlock />}

      {user && !isLoading && !team && (
        <Notice tone="info">
          {isAdmin ? "No teams yet. Load the defaults under SETUP." : "Your account isn't linked to a team yet. Ask an admin."}
        </Notice>
      )}

      {team && (
        <div className="flex flex-col gap-4">
          <CaptainDuel team={team} isAdmin={isAdmin} />
          <CaptainMatches team={team} />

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
