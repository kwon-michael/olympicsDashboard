"use client";

// ============================================
// The RESET tab: save points
// ============================================
// SAVE copies the whole event. RESTORE puts a copy back, after saving the
// current state as an undo point ("Before restoring …"), so every restore can
// itself be undone. Accounts, the game list and the audit log aren't touched.

import { useState } from "react";
import { useLive } from "@/lib/vo/live";
import { SNAPSHOTS } from "@/lib/vo/queries";
import { useAction } from "@/lib/vo/use-action";
import { deleteSnapshot, restoreSnapshot, saveSnapshot } from "@/lib/vo/actions/snapshots";
import type { VoSnapshot } from "@/lib/vo/types";
import { FieldLabel, LoadingBlock, Notice, Panel, PixelButton, PixelInput } from "@/components/v2/ui";
import { cn } from "@/lib/utils";

const WHEN = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** What the list says a save point holds. */
const COUNTS: [table: string, one: string, many: string][] = [
  ["vo_matches", "match", "matches"],
  ["vo_points", "points entry", "points entries"],
  ["vo_prelim_runs", "run", "runs"],
  ["vo_kahoot", "Kahoot name", "Kahoot names"],
  ["vo_players", "drafted player", "drafted players"],
];

function describe(summary: Record<string, number>): string {
  return COUNTS.map(([t, one, many]) => {
    const n = summary[t] ?? 0;
    return `${n} ${n === 1 ? one : many}`;
  }).join(" · ");
}

export function ResetAdmin() {
  const { data, error } = useLive(SNAPSHOTS.key, SNAPSHOTS.tables, SNAPSHOTS.fetch);
  if (error) return <Notice tone="warn">Couldn&apos;t load the save points. Has migrate_snapshots.sql been run?</Notice>;
  if (!data) return <LoadingBlock />;
  const undo = data[0]?.kind === "auto" ? data[0] : null;
  return (
    <div className="flex flex-col gap-8">
      <SavePanel />
      {undo && <UndoPanel snap={undo} />}
      <Panel title={`SAVE POINTS (${data.length})`}>
        {data.length === 0 ? (
          <p className="text-sm text-dust">No save points yet.</p>
        ) : (
          <ul className="divide-y-2 divide-hairline">
            {data.map((s) => (
              <SnapshotRow key={s.id} snap={s} />
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

function SavePanel() {
  const action = useAction();
  const [label, setLabel] = useState("");
  const [saved, setSaved] = useState<string | null>(null);
  const save = async () => {
    const r = await action.run(() => saveSnapshot(label));
    if (r.ok) {
      setSaved(label.trim() || "Save point");
      setLabel("");
    }
  };
  return (
    <Panel title="SAVE THE EVENT">
      <div className="flex flex-col gap-3">
        <p className="text-sm text-dust">Teams, matches, points, runs, Kahoot, to-dos and roles. Accounts and game settings aren&apos;t touched.</p>
        <FieldLabel htmlFor="snap-label">NAME</FieldLabel>
        <div className="flex flex-wrap gap-2">
          <PixelInput
            id="snap-label"
            className="min-w-0 flex-1 basis-56"
            placeholder="Before the practice run"
            maxLength={80}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && !action.pending && save()}
          />
          <PixelButton loading={action.pending} onClick={save}>
            SAVE
          </PixelButton>
        </div>
        {saved && !action.error && (
          <Notice tone="info" onDismiss={() => setSaved(null)}>
            Saved &quot;{saved}&quot;.
          </Notice>
        )}
        {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}
      </div>
    </Panel>
  );
}

function UndoPanel({ snap }: { snap: VoSnapshot }) {
  const action = useAction();
  return (
    <Panel title="JUST RESTORED">
      <div className="flex flex-col gap-3">
        <p className="text-sm text-dust">Changed your mind? This puts things back to how they were right before.</p>
        <div>
          <PixelButton variant="outline" loading={action.pending} onClick={() => action.run((c) => restoreSnapshot(snap.id, c))}>
            UNDO LAST RESTORE
          </PixelButton>
        </div>
        {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}
      </div>
    </Panel>
  );
}

function SnapshotRow({ snap }: { snap: VoSnapshot }) {
  const action = useAction();
  return (
    <li className="flex flex-col gap-2 py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span
          className={cn(
            "font-pixel px-2 py-1 text-[9px] leading-none ring-2 ring-inset",
            snap.kind === "save" ? "text-signal ring-signal" : "text-dust ring-hairline"
          )}
        >
          {snap.kind === "save" ? "SAVE" : "UNDO POINT"}
        </span>
        <span className="min-w-0 flex-1 basis-48 font-semibold text-bone">{snap.label}</span>
        <div className="flex gap-2">
          <PixelButton size="sm" loading={action.pending} onClick={() => action.run((c) => restoreSnapshot(snap.id, c))}>
            RESTORE
          </PixelButton>
          <PixelButton size="sm" variant="ghost" disabled={action.pending} onClick={() => action.run((c) => deleteSnapshot(snap.id, c))}>
            DELETE
          </PixelButton>
        </div>
      </div>
      <p className="text-xs text-dust">
        {WHEN.format(new Date(snap.created_at))}
        {snap.created_by_name ? ` · ${snap.created_by_name}` : ""} · {describe(snap.summary)}
      </p>
      {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}
    </li>
  );
}
