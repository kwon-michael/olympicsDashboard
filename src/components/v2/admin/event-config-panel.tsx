"use client";

import { useState } from "react";
import { loadDefaults } from "@/lib/vo/actions/setup";
import { useLive } from "@/lib/vo/live";
import { CONFIG_COUNTS } from "@/lib/vo/queries";
import { useAction } from "@/lib/vo/use-action";
import { LoadingBlock, Notice, Panel, PixelButton } from "@/components/v2/ui";

/**
 * What's in the database, and the button that fills in whatever is missing
 * from the default config (lib/vo/defaults.ts). Loading defaults never
 * overwrites: anything already there, edited or not, is left alone.
 */
export function EventConfigPanel() {
  const { data, isLoading, error } = useLive(
    CONFIG_COUNTS.key,
    CONFIG_COUNTS.tables,
    CONFIG_COUNTS.fetch
  );
  const action = useAction();
  const [done, setDone] = useState<string | null>(null);

  const load = async () => {
    setDone(null);
    const res = await action.run(() => loadDefaults());
    if (res.ok) {
      const d = res.data;
      const added = d.games + d.earners + d.templates + d.teams;
      setDone(
        added === 0
          ? "Everything was already there. Nothing changed."
          : `Added ${d.games} games, ${d.earners} earners, ${d.templates} templates and ${d.teams} teams.`
      );
    }
  };

  return (
    <Panel
      title="EVENT CONFIG"
      actions={
        <PixelButton size="sm" onClick={load} loading={action.pending}>
          LOAD DEFAULTS
        </PixelButton>
      }
    >
      {error && (
        <Notice>
          Couldn&apos;t read the event tables. If this is a new database, run
          supabase/virtualympics.sql in the Supabase SQL editor first.
        </Notice>
      )}
      {isLoading && <LoadingBlock />}
      {data && (
        <dl className="grid grid-cols-4 gap-2 text-center">
          {(
            [
              ["GAMES", data.games],
              ["EARNERS", data.earners],
              ["DRAFTS", data.templates],
              ["TEAMS", data.teams],
            ] as const
          ).map(([label, n]) => (
            <div key={label} className="bg-void py-3 ring-2 ring-hairline ring-inset">
              <dd className="font-pixel text-base leading-none text-bone">{n}</dd>
              <dt className="font-pixel mt-2 text-[7px] leading-none text-dust">{label}</dt>
            </div>
          ))}
        </dl>
      )}
      <div className="mt-4 space-y-2">
        {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}
        {done && <Notice tone="info">{done}</Notice>}
      </div>
    </Panel>
  );
}
