"use client";

// ============================================
// GamesPanel — which games are in each draft's pool
// ============================================
// Turning a game off removes it from future drafts; drafts that already used
// it keep it.

import { useLive, rows } from "@/lib/vo/live";
import { setGameActive } from "@/lib/vo/actions/setup";
import { useAction } from "@/lib/vo/use-action";
import type { GameCategory, VoGame } from "@/lib/vo/types";
import { LoadingBlock, Notice, Panel } from "@/components/v2/ui";
import { cn } from "@/lib/utils";

const CATEGORIES: { key: GameCategory; label: string }[] = [
  { key: "block1", label: "BLOCK 1" },
  { key: "block2", label: "BLOCK 2" },
  { key: "duel", label: "DUEL NIGHT" },
  { key: "finals", label: "FINALS" },
];

export function GamesPanel() {
  const { data: games, isLoading } = useLive("games", ["vo_games"], async (s) =>
    s.from("vo_games").select("*").order("sort_order").then(rows<VoGame[]>)
  );
  const action = useAction();

  return (
    <Panel title="GAMES">
      {isLoading || !games ? (
        <LoadingBlock />
      ) : (
        <div className="space-y-5">
          {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}
          {CATEGORIES.map((c) => {
            const list = games.filter((g) => g.category === c.key);
            if (!list.length) return null;
            return (
              <div key={c.key}>
                <p className="font-pixel mb-2 text-[8px] leading-none text-dust">
                  {c.label} <span className="text-bone">{list.filter((g) => g.active).length}</span>/{list.length}
                </p>
                <div className="flex flex-wrap gap-2">
                  {list.map((g) => (
                    <button
                      key={g.id}
                      disabled={action.pending}
                      aria-pressed={g.active}
                      onClick={() => action.run(() => setGameActive(g.id, !g.active))}
                      className={cn(
                        "px-3 py-2 text-xs ring-2 ring-inset disabled:opacity-60",
                        g.active ? "bg-void text-bone ring-signal" : "text-dust/60 line-through ring-hairline"
                      )}
                    >
                      {g.name}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Panel>
  );
}
