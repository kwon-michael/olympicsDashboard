"use client";

// ============================================
// /admin/prelim — Torch Run's times and scores, and picking captains
// ============================================
// The ranking only informs: making someone a captain is the role select on
// their row.

import { useEffect, useState } from "react";
import { AccountControls } from "@/components/v2/admin/account-controls";
import { FieldLabel, LoadingBlock, Notice, PageHeading, Panel, PixelButton, PixelInput } from "@/components/v2/ui";
import { removeRuns, restoreRuns, setPrelimWindow, setRunRemoved, setTorchHidden } from "@/lib/vo/actions/prelim";
import { formatWhen } from "@/lib/vo/format";
import { useLive } from "@/lib/vo/live";
import { CAPTAIN_SPOTS, prelimState, type RankedBest } from "@/lib/vo/prelim";
import { KAHOOT, PRELIM, SETTINGS, fetchAccounts, fetchPlayerRuns, fetchRemovedRuns, fetchTeamsOnly, type Account } from "@/lib/vo/queries";
import type { VoPrelimRun, VoSettings, VoTeam } from "@/lib/vo/types";
import { CaptainRanking, KahootPanel } from "@/components/v2/admin/kahoot-panels";
import { useAction } from "@/lib/vo/use-action";
import { cn } from "@/lib/utils";

/** Past this, the removed list stops: RESTORE ALL still covers every one. */
const SHOWN_REMOVED = 100;

/** Whether players can see Torch Run at all. Admins always can. */
function VisibilityPanel({ settings }: { settings: VoSettings }) {
  const action = useAction();
  const missing = settings.torch_hidden === undefined;
  const hidden = !!settings.torch_hidden;
  return (
    <Panel
      title="TORCH RUN FOR PLAYERS"
      actions={
        <span className={cn("font-pixel text-[10px] leading-none", hidden ? "text-[#F2C14E]" : "text-signal")}>
          {hidden ? "HIDDEN" : "SHOWING"}
        </span>
      }
    >
      {missing ? (
        <Notice tone="warn">Run migrate_torch_hidden.sql to use this.</Notice>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <PixelButton size="sm" loading={action.pending} onClick={() => action.run(() => setTorchHidden(!hidden))}>
            {hidden ? "SHOW TO PLAYERS" : "HIDE FROM PLAYERS"}
          </PixelButton>
          <span className="text-xs text-dust">
            {hidden ? "Only admins can see or play it." : "Everyone signed in can play."}
          </span>
        </div>
      )}
      {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}
    </Panel>
  );
}

export default function AdminPrelimPage() {
  const { data: settings } = useLive(SETTINGS.key, SETTINGS.tables, SETTINGS.fetch);
  const { data: ranking, error } = useLive(PRELIM.key, PRELIM.tables, PRELIM.fetch);
  const { data: removed = [] } = useLive("prelim-removed", ["vo_prelim_runs"], fetchRemovedRuns);
  const { data: accounts = [] } = useLive("accounts", ["vo_teams"], fetchAccounts);
  const { data: teams = [] } = useLive("teams-only", ["vo_teams"], fetchTeamsOnly);
  const { data: kahoot, error: kahootError } = useLive(KAHOOT.key, KAHOOT.tables, KAHOOT.fetch);
  const linked = teams.filter((t) => t.captain_user_id).length;

  return (
    <>
      <PageHeading kicker="CONTROL PANEL" title="PRELIM: TORCH RUN + KAHOOT" />
      <div className="flex flex-col gap-8">
        {settings && <VisibilityPanel settings={settings} />}
        {settings && <TimesPanel key={`${settings.prelim_opens_at}|${settings.prelim_closes_at}`} settings={settings} />}

        <CaptainRanking entries={kahoot} best={ranking} />
        <KahootPanel entries={kahoot} accounts={accounts} error={kahootError} />

        <Panel
          title={`TORCH RUN SCORES (${ranking?.length ?? 0})`}
          actions={
            <>
              <span className={cn("font-pixel text-[10px] leading-none", linked >= CAPTAIN_SPOTS ? "text-signal" : "text-dust")}>
                {linked} OF {CAPTAIN_SPOTS} TEAMS HAVE A CAPTAIN
              </span>
              <ClearLeaderboard players={ranking?.length ?? 0} />
            </>
          }
        >
          {error ? (
            <Notice>Couldn&apos;t load the scores. Has migrate_torch_run.sql been run?</Notice>
          ) : !ranking ? (
            <LoadingBlock />
          ) : ranking.length === 0 ? (
            <p className="py-4 text-sm text-dust">No scores yet.</p>
          ) : (
            <ol>
              {ranking.map((r, i) => (
                <ScoreRow key={r.id} row={r} top={i < CAPTAIN_SPOTS} line={i === CAPTAIN_SPOTS - 1} account={accounts.find((a) => a.id === r.user_id)} teams={teams} />
              ))}
            </ol>
          )}
        </Panel>

        {removed.length > 0 && (
          <Panel title={`REMOVED SCORES (${removed.length})`} actions={<RestoreAll count={removed.length} />}>
            <ul className="divide-y-2 divide-hairline">
              {removed.slice(0, SHOWN_REMOVED).map((r) => (
                <RemovedRow key={r.id} run={r} />
              ))}
            </ul>
            {removed.length > SHOWN_REMOVED && (
              <p className="pt-3 text-xs text-dust">And {removed.length - SHOWN_REMOVED} more, lower scores.</p>
            )}
          </Panel>
        )}
      </div>
    </>
  );
}

/** For a datetime-local field: the viewer's own time, to the minute. */
function toLocal(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}
const toIso = (local: string) => (local ? new Date(local).toISOString() : null);

function TimesPanel({ settings }: { settings: VoSettings }) {
  const action = useAction();
  const [opens, setOpens] = useState(toLocal(settings.prelim_opens_at));
  const [closes, setCloses] = useState(toLocal(settings.prelim_closes_at));
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 5_000);
    return () => clearInterval(t);
  }, []);

  const state = prelimState(settings, now);
  const changed = opens !== toLocal(settings.prelim_opens_at) || closes !== toLocal(settings.prelim_closes_at);

  return (
    <Panel
      title="WHEN SCORES COUNT"
      actions={
        <span className={cn("font-pixel text-[10px] leading-none", state === "open" ? "text-signal" : "text-[#F2C14E]")}>
          {state === "open" ? "OPEN NOW" : state === "soon" ? "NOT OPEN YET" : "CLOSED"}
        </span>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <div>
            <FieldLabel htmlFor="opens">OPENS (BLANK = ALREADY OPEN)</FieldLabel>
            <PixelInput id="opens" type="datetime-local" className="[color-scheme:dark]" value={opens} onChange={(e) => setOpens(e.target.value)} />
          </div>
          <div>
            <FieldLabel htmlFor="closes">CLOSES (BLANK = NEVER)</FieldLabel>
            <PixelInput id="closes" type="datetime-local" className="[color-scheme:dark]" value={closes} onChange={(e) => setCloses(e.target.value)} />
          </div>
          <PixelButton
            size="sm"
            disabled={!changed}
            loading={action.pending}
            onClick={() => action.run(() => setPrelimWindow(toIso(opens), toIso(closes)))}
          >
            SAVE TIMES
          </PixelButton>
        </div>
        {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}
      </div>
    </Panel>
  );
}

function ScoreRow({ row, top, line, account, teams }: { row: RankedBest; top: boolean; line: boolean; account?: Account; teams: VoTeam[] }) {
  const action = useAction();
  const [open, setOpen] = useState(false);
  const remove = () => {
    if (!window.confirm(`Take down ${row.player_name}'s ${row.score}? Their next best run will show instead.`)) return;
    action.run(() => setRunRemoved(row.id, true));
  };
  return (
    <li>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b-2 border-hairline py-3">
        <span className={cn("font-pixel w-8 shrink-0 text-xs leading-none", top ? "text-[#F2C14E]" : "text-dust")}>{row.rank}</span>
        <div className="min-w-0 flex-1 basis-40">
          <p className="truncate text-sm text-bone">{row.player_name}</p>
          <p className="mt-1 text-xs text-dust">
            {row.runs} run{row.runs === 1 ? "" : "s"}, best {formatWhen(row.finished_at)}
            {row.flagged && (
              <span className="font-pixel ml-2 text-[9px] text-[#F2C14E]" title="The run took longer than it should have. Could just be a bad connection.">
                SLOW RUN
              </span>
            )}
          </p>
        </div>
        <span className="font-pixel w-16 shrink-0 text-right text-sm leading-none text-bone">{row.score}</span>
        {account && <AccountControls account={account} teams={teams} />}
        <PixelButton size="sm" variant="ghost" onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? "HIDE RUNS" : `RUNS (${row.runs})`}
        </PixelButton>
        <PixelButton size="sm" variant="ghost" onClick={remove} loading={action.pending} className="hover:text-[#F07050]">
          REMOVE BEST
        </PixelButton>
      </div>
      {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}
      {open && <PlayerRuns userId={row.user_id} name={row.player_name} />}
      {line && (
        <p className="font-pixel flex items-center gap-3 py-2 text-[9px] leading-none text-[#F2C14E]">
          <span className="h-0.5 flex-1 bg-[#F2C14E]" aria-hidden />
          TOP {CAPTAIN_SPOTS}
          <span className="h-0.5 flex-1 bg-[#F2C14E]" aria-hidden />
        </p>
      )}
    </li>
  );
}

/** Every run a player has finished, each with its own remove or restore. */
function PlayerRuns({ userId, name }: { userId: string; name: string }) {
  const { data: runs, error } = useLive(["prelim-player-runs", userId], ["vo_prelim_runs"], (s) => fetchPlayerRuns(s, userId));
  const action = useAction();
  const live = runs?.filter((r) => !r.removed).length ?? 0;
  const removeAll = () => {
    if (!window.confirm(`Take down all ${live} of ${name}'s scores? They drop off the leaderboard until restored.`)) return;
    action.run(() => removeRuns(userId));
  };
  return (
    <div className="mb-3 ml-4 border-l-4 border-hairline pl-3">
      {error && <Notice>Couldn&apos;t load the runs.</Notice>}
      {!runs ? (
        <LoadingBlock />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 py-2">
            <span className="font-pixel text-[9px] leading-none text-dust">
              {runs.length} RUN{runs.length === 1 ? "" : "S"}, {live} ON THE BOARD
            </span>
            <PixelButton size="sm" variant="danger" onClick={removeAll} loading={action.pending} disabled={live === 0}>
              REMOVE ALL
            </PixelButton>
          </div>
          {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}
          <ul className="divide-y-2 divide-hairline">
            {runs.map((r) => (
              <RunRow key={`${r.id}|${r.removed}`} run={r} />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function RunRow({ run }: { run: VoPrelimRun }) {
  const action = useAction();
  return (
    <li className={cn("flex flex-wrap items-center gap-x-4 gap-y-2 py-2", run.removed && "opacity-60")}>
      <span className={cn("font-pixel w-16 text-xs leading-none", run.removed ? "text-dust line-through" : "text-bone")}>{run.score}</span>
      <span className="min-w-0 flex-1 text-xs text-dust">
        {formatWhen(run.finished_at!)} &middot; {Math.round((run.ticks ?? 0) / 60)}s &middot; {run.embers} embers
        {run.flagged && <span className="font-pixel ml-2 text-[9px] text-[#F2C14E]">SLOW RUN</span>}
      </span>
      <PixelButton
        size="sm"
        variant={run.removed ? "outline" : "ghost"}
        onClick={() => action.run(() => setRunRemoved(run.id, !run.removed))}
        loading={action.pending}
        className={run.removed ? undefined : "hover:text-[#F07050]"}
      >
        {run.removed ? "RESTORE" : "REMOVE"}
      </PixelButton>
      {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}
    </li>
  );
}

/** Every score off the board at once, after typing RESET. Nothing is deleted. */
function ClearLeaderboard({ players }: { players: number }) {
  const action = useAction();
  const [done, setDone] = useState<number | null>(null);
  const clear = async () => {
    const typed = window.prompt(
      `This takes every Torch Run score off the leaderboard (${players} player${players === 1 ? "" : "s"}). They can be restored from REMOVED SCORES.\n\nType RESET to confirm.`
    );
    if (typed?.trim().toUpperCase() !== "RESET") return;
    const res = await action.run(() => removeRuns(null));
    if (res.ok) setDone(res.data.changed);
  };
  return (
    <>
      <PixelButton size="sm" variant="danger" onClick={clear} loading={action.pending} disabled={players === 0}>
        CLEAR LEADERBOARD
      </PixelButton>
      {done !== null && (
        <span className="font-pixel text-[9px] leading-none text-[#F2C14E]">
          {done} RUN{done === 1 ? "" : "S"} REMOVED
        </span>
      )}
      {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}
    </>
  );
}

function RestoreAll({ count }: { count: number }) {
  const action = useAction();
  const restore = () => {
    if (!window.confirm(`Put all ${count} removed scores back on the leaderboard?`)) return;
    action.run(() => restoreRuns(null));
  };
  return (
    <>
      <PixelButton size="sm" variant="outline" onClick={restore} loading={action.pending}>
        RESTORE ALL
      </PixelButton>
      {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}
    </>
  );
}

function RemovedRow({ run }: { run: VoPrelimRun }) {
  const action = useAction();
  return (
    <li className="flex flex-wrap items-center gap-4 py-3">
      <span className="min-w-0 flex-1 truncate text-sm text-dust">
        {run.player_name}
        {run.finished_at && <span className="ml-2 text-xs text-dust/70">{formatWhen(run.finished_at)}</span>}
      </span>
      <span className="font-pixel text-xs leading-none text-dust line-through">{run.score}</span>
      <PixelButton size="sm" variant="outline" onClick={() => action.run(() => setRunRemoved(run.id, false))} loading={action.pending}>
        RESTORE
      </PixelButton>
      {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}
    </li>
  );
}
