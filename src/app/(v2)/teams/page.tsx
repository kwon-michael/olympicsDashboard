"use client";

// ============================================
// /teams — the six teams, live
// ============================================
// Public. Names, colours, pools, seeds and rosters, straight from the shared
// state: an admin renaming a team or moving a player shows up here on every
// screen without a refresh.

import { PageHeading, Panel, LoadingBlock, Notice, TeamSwatch } from "@/components/v2/ui";
import { useLive } from "@/lib/vo/live";
import { TEAMS } from "@/lib/vo/queries";

export default function TeamsPage() {
  const { data, isLoading, error } = useLive(TEAMS.key, TEAMS.tables, TEAMS.fetch);

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <PageHeading kicker="THE ROSTER" title="TEAMS">
        Six teams of five. Pools are set after the opening night draft.
      </PageHeading>

      {error && <Notice>Couldn&apos;t load the teams. Retrying when the connection comes back.</Notice>}
      {isLoading && <LoadingBlock />}

      {data && data.teams.length === 0 && (
        <Notice tone="info">No teams yet. They appear here once an admin sets them up.</Notice>
      )}

      {data && data.teams.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.teams.map((team) => (
            <Panel
              key={team.id}
              edge={team.color}
              title={
                <span className="flex items-center gap-2">
                  <TeamSwatch color={team.color} />
                  <span className="uppercase">{team.name}</span>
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
              <ul className="space-y-1.5 text-sm">
                {team.players.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2 text-bone">
                    <span className="truncate">{p.name}</span>
                    {p.is_captain && (
                      <span className="font-pixel shrink-0 bg-signal px-1.5 py-1 text-[7px] leading-none text-void">
                        C
                      </span>
                    )}
                  </li>
                ))}
                {team.players.length === 0 && <li className="text-dust">No players yet.</li>}
              </ul>
            </Panel>
          ))}
        </div>
      )}
    </div>
  );
}
