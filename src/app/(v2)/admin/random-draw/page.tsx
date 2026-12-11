"use client";

// ============================================
// /admin/random-draw — the free random draw
// ============================================
// For anything that isn't a draft step: a tiebreak, who goes first, a random
// game. The server picks the result; every screen showing the latest spin
// (this one, and the stream overlay from phase 6) lands on it together.

import { useMemo, useState } from "react";
import { useLive, rows } from "@/lib/vo/live";
import { LATEST_ADHOC_SPIN } from "@/lib/vo/queries";
import { useAction } from "@/lib/vo/use-action";
import { adhocSpin } from "@/lib/vo/actions/spins";
import { MAX_SPIN_OPTIONS } from "@/lib/vo/spin";
import type { VoGame, VoTeam } from "@/lib/vo/types";
import { UnboxReel, useSpinPending } from "@/components/v2/unbox-reel";
import { FieldLabel, Notice, PageHeading, Panel, PixelButton } from "@/components/v2/ui";
import { formatWhen } from "@/lib/vo/format";

export default function AdminRandomDrawPage() {
  const { data: latest } = useLive(LATEST_ADHOC_SPIN.key, LATEST_ADHOC_SPIN.tables, LATEST_ADHOC_SPIN.fetch);
  const { data: presets } = useLive("spinner-presets", ["vo_teams", "vo_games"], async (s) => {
    const [teams, games] = await Promise.all([
      s.from("vo_teams").select("*").order("sort_order").then(rows<VoTeam[]>),
      s.from("vo_games").select("*").eq("active", true).order("sort_order").then(rows<VoGame[]>),
    ]);
    return { teams, games };
  });
  const action = useAction();
  const [text, setText] = useState("");
  const pending = useSpinPending(latest ?? null);
  const labels = useMemo(() => text.split("\n").map((l) => l.trim()).filter(Boolean), [text]);

  const fill = (list: string[]) => setText(list.join("\n"));
  const gamesIn = (category: string) => (presets?.games ?? []).filter((g) => g.category === category).map((g) => g.name);

  return (
    <>
      <PageHeading kicker="CONTROL PANEL" title="RANDOM DRAW" />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <Panel title="OPTIONS">
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <PixelButton size="sm" variant="outline" onClick={() => fill((presets?.teams ?? []).map((t) => t.name))}>
                TEAMS
              </PixelButton>
              <PixelButton size="sm" variant="outline" onClick={() => fill(gamesIn("block2"))}>
                SQUAD GAMES
              </PixelButton>
              <PixelButton size="sm" variant="outline" onClick={() => fill(gamesIn("duel"))}>
                DUEL GAMES
              </PixelButton>
              <PixelButton size="sm" variant="outline" onClick={() => fill(gamesIn("finals"))}>
                FINALS GAMES
              </PixelButton>
            </div>
            <div>
              <FieldLabel htmlFor="spin-options">ONE OPTION PER LINE</FieldLabel>
              <textarea
                id="spin-options"
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={10}
                className="w-full bg-void px-3 py-2 text-sm text-bone ring-2 ring-hairline ring-inset placeholder:text-dust/60 focus:ring-signal focus:outline-none"
                placeholder={"Heads\nTails"}
              />
              <p className="mt-1 text-xs text-dust">
                {labels.length} option{labels.length === 1 ? "" : "s"} (2 to {MAX_SPIN_OPTIONS})
              </p>
            </div>
            {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}
            <PixelButton
              size="lg"
              className="w-full"
              loading={action.pending}
              disabled={labels.length < 2 || labels.length > MAX_SPIN_OPTIONS || pending}
              onClick={() => action.run(() => adhocSpin(labels))}
            >
              {pending ? "DRAWING..." : "DRAW"}
            </PixelButton>
          </div>
        </Panel>

        <Panel title="LAST DRAW">
          {latest ? (
            <>
              <UnboxReel key={latest.id} spin={latest} />
              <p className="mt-3 text-center text-xs text-dust">{formatWhen(latest.created_at)}</p>
            </>
          ) : (
            <p className="text-sm text-dust">No draws yet.</p>
          )}
        </Panel>
      </div>
    </>
  );
}
