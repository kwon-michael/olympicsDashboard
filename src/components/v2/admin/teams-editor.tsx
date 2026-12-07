"use client";

import { useState } from "react";
import {
  addPlayer,
  removePlayer,
  setTeamCaptain,
  updatePlayer,
  updateTeam,
  type TeamPatch,
} from "@/lib/vo/actions/setup";
import { useLive } from "@/lib/vo/live";
import {
  TEAMS,
  fetchCaptainAccounts,
  type CaptainAccount,
  type TeamWithPlayers,
} from "@/lib/vo/queries";
import { useAction } from "@/lib/vo/use-action";
import type { Pool, VoPlayer, VoTeam } from "@/lib/vo/types";
import {
  FieldLabel,
  LoadingBlock,
  Notice,
  Panel,
  PixelButton,
  PixelInput,
  PixelSelect,
  TeamSwatch,
} from "@/components/v2/ui";

/**
 * Every team and player, editable. Forms are keyed on the live values they
 * edit, so when another admin saves a change the form here resets to it rather
 * than holding on to a stale copy.
 */
export function TeamsEditor() {
  const { data, isLoading, error } = useLive(TEAMS.key, TEAMS.tables, TEAMS.fetch);
  const { data: accounts = [] } = useLive("captain-accounts", ["vo_teams"], fetchCaptainAccounts);

  if (error) return <Notice>Couldn&apos;t load the teams.</Notice>;
  if (isLoading || !data) return <LoadingBlock />;
  if (data.teams.length === 0) {
    return <Notice tone="info">No teams yet. Press LOAD DEFAULTS to create six placeholder teams.</Notice>;
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        {data.teams.map((team) => (
          <TeamCard key={team.id} team={team} teams={data.teams} accounts={accounts} />
        ))}
      </div>
      <PlayerPool players={data.unassigned} teams={data.teams} />
    </div>
  );
}

function teamFormKey(t: VoTeam) {
  return [t.id, t.name, t.color, t.pool, t.seed, t.seed_locked, t.banner_url].join("|");
}

function TeamCard({
  team,
  teams,
  accounts,
}: {
  team: TeamWithPlayers;
  teams: VoTeam[];
  accounts: CaptainAccount[];
}) {
  const action = useAction();

  return (
    <Panel
      edge={team.color}
      title={
        <span className="flex items-center gap-2">
          <TeamSwatch color={team.color} />
          <span className="uppercase">{team.name}</span>
        </span>
      }
    >
      <div className="space-y-5">
        <TeamForm key={teamFormKey(team)} team={team} />

        <div>
          <FieldLabel htmlFor={`captain-${team.id}`}>CAPTAIN ACCOUNT (SIGNS IN AS THIS TEAM)</FieldLabel>
          <PixelSelect
            id={`captain-${team.id}`}
            value={team.captain_user_id ?? ""}
            disabled={action.pending}
            onChange={(e) => action.run(() => setTeamCaptain(team.id, e.target.value || null))}
          >
            <option value="">No account linked</option>
            {accounts.map((a) => {
              const elsewhere = teams.find((t) => t.captain_user_id === a.id && t.id !== team.id);
              return (
                <option key={a.id} value={a.id}>
                  {a.display_name} ({a.role}){elsewhere ? ` - now on ${elsewhere.name}` : ""}
                </option>
              );
            })}
          </PixelSelect>
          {action.error && (
            <div className="mt-2">
              <Notice onDismiss={action.clearError}>{action.error}</Notice>
            </div>
          )}
        </div>

        <div>
          <FieldLabel>PLAYERS</FieldLabel>
          <ul className="space-y-2">
            {team.players.map((p) => (
              <PlayerRow key={`${p.id}|${p.name}`} player={p} teams={teams} />
            ))}
          </ul>
          <AddPlayer teamId={team.id} />
        </div>
      </div>
    </Panel>
  );
}

function TeamForm({ team }: { team: VoTeam }) {
  const action = useAction();
  const [name, setName] = useState(team.name);
  const [color, setColor] = useState(team.color);
  const [pool, setPool] = useState<Pool | "">(team.pool ?? "");
  const [seed, setSeed] = useState(team.seed?.toString() ?? "");
  const [seedLocked, setSeedLocked] = useState(team.seed_locked);
  const [banner, setBanner] = useState(team.banner_url ?? "");

  const patch: TeamPatch = {};
  if (name !== team.name) patch.name = name;
  if (color.toUpperCase() !== team.color.toUpperCase()) patch.color = color;
  if ((pool || null) !== team.pool) patch.pool = (pool || null) as Pool | null;
  if ((seed ? Number(seed) : null) !== team.seed) patch.seed = seed ? Number(seed) : null;
  if (seedLocked !== team.seed_locked) patch.seed_locked = seedLocked;
  if ((banner.trim() || null) !== team.banner_url) patch.banner_url = banner.trim() || null;
  const dirty = Object.keys(patch).length > 0;

  const id = (f: string) => `${f}-${team.id}`;

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (dirty) action.run((confirm) => updateTeam(team.id, patch, confirm));
      }}
    >
      <div className="grid grid-cols-[1fr_auto] gap-3">
        <div>
          <FieldLabel htmlFor={id("name")}>NAME</FieldLabel>
          <PixelInput id={id("name")} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <FieldLabel htmlFor={id("color")}>COLOUR</FieldLabel>
          <input
            id={id("color")}
            type="color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            className="h-9 w-14 cursor-pointer bg-void p-1 ring-2 ring-hairline ring-inset"
          />
        </div>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <div>
          <FieldLabel htmlFor={id("pool")}>POOL</FieldLabel>
          <PixelSelect id={id("pool")} value={pool} onChange={(e) => setPool(e.target.value as Pool | "")}>
            <option value="">-</option>
            <option value="A">A</option>
            <option value="B">B</option>
          </PixelSelect>
        </div>
        <div>
          <FieldLabel htmlFor={id("seed")}>SEED</FieldLabel>
          <PixelSelect id={id("seed")} value={seed} onChange={(e) => setSeed(e.target.value)}>
            <option value="">-</option>
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </PixelSelect>
        </div>
        <div className="flex items-end pb-2">
          <label className="font-pixel flex cursor-pointer items-center gap-2 text-[8px] leading-none text-dust">
            <input
              type="checkbox"
              checked={seedLocked}
              onChange={(e) => setSeedLocked(e.target.checked)}
              className="h-4 w-4 accent-[var(--color-signal)]"
            />
            LOCK SEED
          </label>
        </div>
      </div>
      <div>
        <FieldLabel htmlFor={id("banner")}>BANNER / LOGO URL</FieldLabel>
        <PixelInput
          id={id("banner")}
          value={banner}
          placeholder="https://"
          onChange={(e) => setBanner(e.target.value)}
        />
      </div>
      <div className="flex items-center gap-3">
        <PixelButton type="submit" size="sm" disabled={!dirty} loading={action.pending}>
          SAVE TEAM
        </PixelButton>
        {dirty && <span className="font-pixel text-[8px] leading-none text-[#F2C14E]">UNSAVED</span>}
      </div>
      {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}
    </form>
  );
}

function PlayerRow({ player, teams }: { player: VoPlayer; teams: VoTeam[] }) {
  const action = useAction();
  const [name, setName] = useState(player.name);

  const saveName = () => {
    if (name.trim() && name.trim() !== player.name) {
      action.run(() => updatePlayer(player.id, { name }));
    } else {
      setName(player.name);
    }
  };

  return (
    <li>
      <div className="flex items-center gap-2">
        <PixelInput
          aria-label="Player name"
          value={name}
          maxLength={40}
          className="py-1.5"
          onChange={(e) => setName(e.target.value)}
          onBlur={saveName}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
        />
        {player.team_id && (
          <button
            type="button"
            title={player.is_captain ? "Captain" : "Make captain"}
            disabled={action.pending}
            onClick={() => action.run(() => updatePlayer(player.id, { is_captain: !player.is_captain }))}
            className={
              player.is_captain
                ? "font-pixel shrink-0 bg-signal px-2 py-2 text-[8px] leading-none text-void"
                : "font-pixel shrink-0 px-2 py-2 text-[8px] leading-none text-dust ring-2 ring-hairline ring-inset hover:text-bone"
            }
          >
            C
          </button>
        )}
        <PixelSelect
          aria-label="Move to team"
          value={player.team_id ?? ""}
          disabled={action.pending}
          className="w-28 shrink-0 py-1.5 text-xs"
          onChange={(e) => action.run(() => updatePlayer(player.id, { team_id: e.target.value || null }))}
        >
          <option value="">Pool</option>
          {teams.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </PixelSelect>
        <button
          type="button"
          aria-label={`Remove ${player.name}`}
          disabled={action.pending}
          onClick={() => {
            if (window.confirm(`Remove ${player.name}?`)) action.run(() => removePlayer(player.id));
          }}
          className="font-pixel shrink-0 px-2 py-2 text-[8px] leading-none text-dust hover:text-[#F07050]"
        >
          X
        </button>
      </div>
      {action.error && (
        <div className="mt-1">
          <Notice onDismiss={action.clearError}>{action.error}</Notice>
        </div>
      )}
    </li>
  );
}

function AddPlayer({ teamId }: { teamId: string | null }) {
  const action = useAction();
  const [name, setName] = useState("");
  return (
    <form
      className="mt-3 flex gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!name.trim()) return;
        const r = await action.run(() => addPlayer(teamId, name));
        if (r.ok) setName("");
      }}
    >
      <PixelInput
        aria-label="New player name"
        value={name}
        maxLength={40}
        placeholder="Add a player"
        className="py-1.5"
        onChange={(e) => setName(e.target.value)}
      />
      <PixelButton type="submit" size="sm" variant="outline" loading={action.pending} disabled={!name.trim()}>
        ADD
      </PixelButton>
      {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}
    </form>
  );
}

/** Players not on a team: the opening night draft pool. */
function PlayerPool({ players, teams }: { players: VoPlayer[]; teams: VoTeam[] }) {
  return (
    <Panel title={`PLAYER POOL (${players.length})`}>
      <p className="mb-3 text-sm text-dust">
        Players not on a team yet. Move them onto a team with the dropdown.
      </p>
      <ul className="space-y-2">
        {players.map((p) => (
          <PlayerRow key={`${p.id}|${p.name}`} player={p} teams={teams} />
        ))}
      </ul>
      <AddPlayer teamId={null} />
    </Panel>
  );
}
