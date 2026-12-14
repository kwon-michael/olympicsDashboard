"use client";

// ============================================
// LineupBuilder — a team's duel lineup
// ============================================
// One player per game, each player once. Captains use it until the reveal
// (which locks it); admins any time.

import { useState } from "react";
import type { DuelView } from "@/components/v2/duels/duel-view";
import { SETTINGS, type TeamWithPlayers } from "@/lib/vo/queries";
import { useLive } from "@/lib/vo/live";
import { checkLineup, type Assignments } from "@/lib/vo/duels";
import { saveLineup } from "@/lib/vo/actions/duels";
import { useAction } from "@/lib/vo/use-action";
import { FieldLabel, Notice, PixelButton, PixelSelect } from "@/components/v2/ui";

type BuilderProps = { view: DuelView; team: TeamWithPlayers; isAdmin: boolean };

/** Starts fresh whenever the saved lineup changes (an admin edit). */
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
  const { data: settings } = useLive(SETTINGS.key, SETTINGS.tables, SETTINGS.fetch);
  const editable = isAdmin || (view.phase === "building" && !settings?.captains_frozen);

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
