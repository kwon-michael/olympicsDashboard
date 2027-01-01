"use client";

// ============================================
// The SCHEDULE tab: team managers, and the week by day
// ============================================
// TEAMS sets each team's pool and the admin who manages it. THE WEEK lists
// every match by day and time, with both teams' managers, and lets an admin
// change a match's start time or who's playing in it. The duels and squad
// games come from the draw (DUELS tab).

import { useMemo, useState } from "react";
import { useLive } from "@/lib/vo/live";
import { MATCHES } from "@/lib/vo/queries";
import { useAction } from "@/lib/vo/use-action";
import { setTeamManager, splitPools } from "@/lib/vo/actions/schedule";
import { updateMatch } from "@/lib/vo/actions/matches";
import { updateTeam } from "@/lib/vo/actions/setup";
import { MANAGER_SUGGESTIONS } from "@/lib/vo/schedule";
import type { MatchBlock, Pool, VoMatch, VoTeam } from "@/lib/vo/types";
import { BLOCK_NAMES, StatusChip } from "@/components/v2/match-row";
import { FieldLabel, LoadingBlock, Notice, Panel, PixelButton, PixelInput, PixelSelect, TeamSwatch } from "@/components/v2/ui";
import { cn } from "@/lib/utils";

// Block 2 is the duels (stored as "duel"), Block 3 the squads ("block2"). A
// duel's time is its draw, when both captains ban and pick.
const SHORT_BLOCK: Record<MatchBlock, string> = { block1: "B1", block2: "B3", duel: "B2 DRAW", finals: "FINALS" };
/** Blocks whose matches updateMatch can edit. */
const MOVABLE: MatchBlock[] = ["block1", "block2", "duel"];

const DAY = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short" });
const TIME = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });

/** "2027-01-04T19:30" in the browser's time zone, for a datetime-local box. */
function toLocalInput(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function ScheduleAdmin() {
  const { data, isLoading } = useLive(MATCHES.key, MATCHES.tables, MATCHES.fetch);
  if (isLoading || !data) return <LoadingBlock />;
  const noColumn = data.teams.length > 0 && data.teams.every((t) => t.manager === undefined);
  return (
    <div className="space-y-6">
      {noColumn && <Notice tone="warn">Run migrate_schedule.sql to save team managers.</Notice>}
      <TeamsPanel teams={data.teams} />
      <TheWeek teams={data.teams} matches={data.matches} />
    </div>
  );
}

// ---- Teams: pool + manager ----

function TeamsPanel({ teams }: { teams: VoTeam[] }) {
  const action = useAction();
  return (
    <Panel
      title="TEAMS + MANAGERS"
      actions={
        teams.length === 6 && (
          <PixelButton size="sm" variant="ghost" loading={action.pending} onClick={() => action.run((c) => splitPools(c))}>
            TEAMS 1–3 = A, 4–6 = B
          </PixelButton>
        )
      }
    >
      {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}
      <datalist id="manager-suggestions">
        {MANAGER_SUGGESTIONS.map((m) => (
          <option key={m} value={m} />
        ))}
      </datalist>
      <ul className="divide-y-2 divide-hairline">
        {teams.map((t) => (
          <TeamRow key={`${t.id}|${t.manager ?? ""}`} team={t} />
        ))}
      </ul>
    </Panel>
  );
}

function TeamRow({ team }: { team: VoTeam }) {
  const action = useAction();
  const saved = team.manager ?? "";
  const [manager, setManager] = useState(saved);
  const save = () => {
    if (manager.trim() === saved) return;
    action.run(() => setTeamManager(team.id, manager.trim() || null));
  };
  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <p className="flex min-w-0 flex-1 basis-32 items-center gap-2 truncate text-sm text-bone">
          <TeamSwatch color={team.color} />
          {team.name}
        </p>
        <PixelSelect
          aria-label={`Pool for ${team.name}`}
          className="w-28"
          value={team.pool ?? ""}
          disabled={action.pending}
          onChange={(e) => {
            // Read now: the box snaps back while "are you sure?" is open.
            const pool = (e.target.value || null) as Pool | null;
            action.run((c) => updateTeam(team.id, { pool }, c));
          }}
        >
          <option value="">NO POOL</option>
          <option value="A">POOL A</option>
          <option value="B">POOL B</option>
        </PixelSelect>
        <PixelInput
          aria-label={`Manager for ${team.name}`}
          list="manager-suggestions"
          placeholder="MANAGER"
          className="w-40"
          value={manager}
          onChange={(e) => setManager(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
        />
      </div>
      {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}
    </li>
  );
}

// ---- The week, by day ----

function TheWeek({ teams, matches }: { teams: VoTeam[]; matches: VoMatch[] }) {
  const byId = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);
  const live = matches.filter((m) => m.status !== "cancelled");
  const timed = live
    .filter((m) => m.scheduled_at)
    .sort((a, b) => Date.parse(a.scheduled_at!) - Date.parse(b.scheduled_at!));
  const untimed = live.filter((m) => !m.scheduled_at);

  const days: { day: string; list: VoMatch[] }[] = [];
  for (const m of timed) {
    const day = DAY.format(new Date(m.scheduled_at!)).toUpperCase();
    const last = days[days.length - 1];
    if (last?.day === day) last.list.push(m);
    else days.push({ day, list: [m] });
  }

  return (
    <Panel title={`THE WEEK (${live.length})`}>
      {live.length === 0 ? (
        <p className="text-xs text-dust">No matches yet.</p>
      ) : (
        <div className="flex flex-col gap-6">
          {days.map((d) => (
            <section key={d.day}>
              <h3 className="font-pixel mb-2 text-[10px] leading-none text-signal sm:text-xs">{d.day}</h3>
              <ul className="divide-y-2 divide-hairline">
                {d.list.map((m) => (
                  <WeekRow key={`${m.id}|${m.scheduled_at}|${m.team_a_id}|${m.team_b_id}`} match={m} byId={byId} teams={teams} />
                ))}
              </ul>
            </section>
          ))}
          {untimed.length > 0 && (
            <section>
              <h3 className="font-pixel mb-2 text-[10px] leading-none text-[#F2C14E] sm:text-xs">NO TIME YET</h3>
              <ul className="divide-y-2 divide-hairline">
                {untimed.map((m) => (
                  <WeekRow key={`${m.id}|none|${m.team_a_id}|${m.team_b_id}`} match={m} byId={byId} teams={teams} />
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </Panel>
  );
}

function Side({ team }: { team: VoTeam | undefined }) {
  if (!team) return <span className="text-dust">TBD</span>;
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <TeamSwatch color={team.color} />
      <span className="truncate text-bone">{team.name}</span>
      <span className={cn("text-[11px]", team.manager ? "text-dust" : "text-[#F07050]")}>
        ({team.manager || "no manager"})
      </span>
    </span>
  );
}

function WeekRow({ match, byId, teams }: { match: VoMatch; byId: Map<string, VoTeam>; teams: VoTeam[] }) {
  const action = useAction();
  const [editing, setEditing] = useState(false);
  const [when, setWhen] = useState(match.scheduled_at ? toLocalInput(match.scheduled_at) : "");
  const [teamA, setTeamA] = useState(match.team_a_id ?? "");
  const [teamB, setTeamB] = useState(match.team_b_id ?? "");
  const movable = MOVABLE.includes(match.block) && !!match.team_a_id && !!match.team_b_id;

  const cancel = () => {
    setEditing(false);
    setWhen(match.scheduled_at ? toLocalInput(match.scheduled_at) : "");
    setTeamA(match.team_a_id ?? "");
    setTeamB(match.team_b_id ?? "");
    action.clearError();
  };

  const save = async () => {
    const iso = when ? new Date(when).toISOString() : null;
    const r = await action.run(() =>
      updateMatch(match.id, {
        block: match.block,
        round: match.round,
        teamAId: teamA,
        teamBId: teamB,
        scheduledAt: iso,
      })
    );
    if (r.ok) setEditing(false);
  };

  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <span className="font-pixel w-20 text-[10px] leading-none text-bone">
          {match.scheduled_at ? TIME.format(new Date(match.scheduled_at)).toUpperCase() : "—"}
        </span>
        <span className="font-pixel w-24 text-[9px] leading-none text-dust" title={BLOCK_NAMES[match.block]}>
          {SHORT_BLOCK[match.block]} · R{match.round}
        </span>
        <span className="flex min-w-0 flex-1 basis-64 flex-wrap items-center gap-x-3 gap-y-1">
          <Side team={match.team_a_id ? byId.get(match.team_a_id) : undefined} />
          <span className="font-pixel text-[9px] text-dust">VS</span>
          <Side team={match.team_b_id ? byId.get(match.team_b_id) : undefined} />
        </span>
        <StatusChip status={match.status} />
        {movable && !editing && (
          <PixelButton size="sm" variant="ghost" onClick={() => setEditing(true)}>
            EDIT
          </PixelButton>
        )}
      </div>
      {editing && (
        <div className="mt-2 flex flex-wrap items-end gap-2">
          <div className="flex flex-col gap-1">
            <FieldLabel htmlFor={`when-${match.id}`}>START</FieldLabel>
            <PixelInput id={`when-${match.id}`} type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
          </div>
          {([
            ["a", teamA, setTeamA],
            ["b", teamB, setTeamB],
          ] as const).map(([side, value, set]) => (
            <div key={side} className="flex flex-col gap-1">
              <FieldLabel htmlFor={`team-${side}-${match.id}`}>{side === "a" ? "TEAM" : "VS"}</FieldLabel>
              <PixelSelect id={`team-${side}-${match.id}`} value={value} onChange={(e) => set(e.target.value)}>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </PixelSelect>
            </div>
          ))}
          <PixelButton size="sm" loading={action.pending} disabled={teamA === teamB} onClick={save}>
            SAVE
          </PixelButton>
          <PixelButton size="sm" variant="ghost" onClick={cancel}>
            CANCEL
          </PixelButton>
        </div>
      )}
      {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}
    </li>
  );
}
