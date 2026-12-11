"use client";

// ============================================
// LineupBuilder and SwapPanel — a team's duel lineup
// ============================================
// LineupBuilder: one player per game, each player once. Captains use it until
// the reveal; admins any time. SwapPanel: the higher seed's one swap, while
// the admin holds the window open.

import { useState } from "react";
import type { DuelView } from "@/components/v2/duels/duel-view";
import type { TeamWithPlayers } from "@/lib/vo/queries";
import { checkLineup, checkSwap, type Assignments } from "@/lib/vo/duels";
import { saveLineup, spendSwap } from "@/lib/vo/actions/duels";
import { useAction } from "@/lib/vo/use-action";
import { FieldLabel, Notice, PixelButton, PixelSelect } from "@/components/v2/ui";

type BuilderProps = { view: DuelView; team: TeamWithPlayers; isAdmin: boolean };

/** Starts fresh whenever the saved lineup changes (an admin edit, the swap). */
export function LineupBuilder(props: BuilderProps) {
  const saved = props.view.lineup(props.team.id);
  return <Builder key={`${props.team.id}:${JSON.stringify(saved?.assignments ?? {})}`} {...props} />;
}

function Builder({ view, team, isAdmin }: BuilderProps) {
  const saved = view.lineup(team.id);
  const [draft, setDraft] = useState<Assignments>(() => ({ ...(saved?.assignments ?? {}) }));
  const action = useAction();
  const gameIds = view.games.map((g) => g.id);
  const problem = checkLineup(gameIds, team.players.map((p) => p.id), draft);
  const unchanged = !!saved && gameIds.every((g) => saved.assignments[g] === draft[g]);
  const used = new Set(Object.values(draft));
  const editable = isAdmin || view.phase === "building";

  if (!view.draftDone || !view.draft) return null;

  return (
    <div className="space-y-3">
      {view.games.map((g) => (
        <div key={g.id}>
          <FieldLabel htmlFor={`lineup-${team.id}-${g.id}`}>
            GAME {g.game}: {g.name.toUpperCase()}
          </FieldLabel>
          <PixelSelect
            id={`lineup-${team.id}-${g.id}`}
            value={draft[g.id] ?? ""}
            disabled={!editable}
            onChange={(e) => setDraft((d) => ({ ...d, [g.id]: e.target.value }))}
          >
            <option value="">Pick a player</option>
            {team.players.map((p) => (
              <option key={p.id} value={p.id} disabled={used.has(p.id) && draft[g.id] !== p.id}>
                {p.name}
              </option>
            ))}
          </PixelSelect>
        </div>
      ))}
      {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}
      {editable && (
        <PixelButton
          className="w-full"
          size="lg"
          loading={action.pending}
          disabled={!!problem || unchanged}
          onClick={() => action.run((confirm) => saveLineup(view.draft!.id, team.id, draft, confirm))}
        >
          {saved?.submitted_at ? (unchanged ? "LINEUP SAVED" : "SAVE CHANGES") : "SUBMIT LINEUP"}
        </PixelButton>
      )}
    </div>
  );
}

export function SwapPanel({ view, team }: { view: DuelView; team: TeamWithPlayers }) {
  const [x, setX] = useState("");
  const [y, setY] = useState("");
  const action = useAction();
  const lineup = view.lineup(team.id);
  const draft = view.draft;
  if (!draft || !lineup || team.id !== draft.high_seed_team_id || !view.token) return null;

  const gameIds = view.games.map((g) => g.id);
  const blocked = checkSwap(
    {
      revealed: !!draft.lineups_revealed_at,
      windowOpen: draft.swap_window_open,
      locked: !!draft.lineups_locked_at,
      isHighSeed: true,
      tokenUsed: view.token.used,
    },
    gameIds,
    x || "a",
    y || "b"
  );
  const who = (gameId: string) => team.players.find((p) => p.id === lineup.assignments[gameId])?.name ?? "?";
  const label = (gameId: string) => {
    const g = view.games.find((v) => v.id === gameId);
    return `${g?.name ?? gameId} (${who(gameId)})`;
  };

  if (view.token.used) return <p className="font-pixel text-[9px] leading-relaxed text-dust">SWAP USED</p>;
  if (blocked && !/two different/.test(blocked)) {
    return <p className="font-pixel text-[9px] leading-relaxed text-dust">{draft.lineups_locked_at ? "LINEUPS LOCKED" : "SWAP WINDOW CLOSED"}</p>;
  }

  return (
    <div className="space-y-3">
      {(["x", "y"] as const).map((k) => (
        <div key={k}>
          <FieldLabel htmlFor={`swap-${k}`}>{k === "x" ? "THIS PLAYER" : "TRADES WITH"}</FieldLabel>
          <PixelSelect id={`swap-${k}`} value={k === "x" ? x : y} onChange={(e) => (k === "x" ? setX : setY)(e.target.value)}>
            <option value="">Pick a game</option>
            {view.games.map((g) => (
              <option key={g.id} value={g.id} disabled={(k === "x" ? y : x) === g.id}>
                {label(g.id)}
              </option>
            ))}
          </PixelSelect>
        </div>
      ))}
      {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}
      <PixelButton
        className="w-full"
        size="lg"
        loading={action.pending}
        disabled={!x || !y || x === y}
        onClick={() => {
          if (!window.confirm(`Swap ${who(x)} and ${who(y)}? You only get one.`)) return;
          action.run(() => spendSwap(draft.id, team.id, x, y));
        }}
      >
        USE SWAP
      </PixelButton>
    </div>
  );
}
