"use client";

// ============================================
// DraftBoard — one draft, as everyone sees it
// ============================================
// The same board for the public, the two captains and the admins; what
// differs is which buttons show. Whose turn it is comes from the same engine
// the server checks moves with (lib/vo/draft.ts), so the board never offers a
// move the server would refuse, short of someone else getting there first.
//
// A spun game is hidden until the wheel lands, on every screen at the same
// moment, so the board can't spoil the wheel.

import { useMemo, useState } from "react";
import Link from "next/link";
import { useAppStore } from "@/lib/store";
import { useLive } from "@/lib/vo/live";
import { DRAFT, MY_SECRETS, SETTINGS, fetchMyTeamId, type DraftData } from "@/lib/vo/queries";
import { useAction } from "@/lib/vo/use-action";
import {
  availableGames,
  checkAgree,
  checkChoose,
  checkSpin,
  conditionMet,
  currentStep,
  describeStep,
  isComplete,
  playOrder,
  usesLockIn,
  lockInMs,
  type Mover,
} from "@/lib/vo/draft";
import { matchLabel, readResult } from "@/lib/vo/results";
import { chooseGame, spinStep } from "@/lib/vo/actions/drafts";
import type { DraftStep, VoGame, VoSpin, VoTeam } from "@/lib/vo/types";
import { UnboxReel, useSpinPending } from "@/components/v2/unbox-reel";
import { DraftAdminPanel } from "@/components/v2/draft/draft-admin-panel";
import { SecretPick } from "@/components/v2/draft/secret-pick";
import { AgreeReveal } from "@/components/v2/draft/agree-reveal";
import { PickReveal, freshPick } from "@/components/v2/draft/pick-reveal";
import { LoadingBlock, Notice, PageHeading, PixelButton, Panel, TeamSwatch } from "@/components/v2/ui";
import { cn } from "@/lib/utils";

export function DraftBoard({ draftId }: { draftId: string }) {
  const user = useAppStore((s) => s.user);
  const userId = user?.id ?? null;
  const { data, isLoading, error } = useLive(DRAFT.key(draftId), DRAFT.tables, (s) => DRAFT.fetch(s, draftId));
  const { data: myTeamId } = useLive(
    ["my-team", userId ?? ""],
    ["vo_teams"],
    async (s) => (userId ? fetchMyTeamId(s, userId) : null),
    { enabled: !!userId }
  );

  if (error) return <Notice>Couldn&apos;t load the draft. Retrying when the connection comes back.</Notice>;
  if (isLoading) return <LoadingBlock />;
  if (!data) return <Notice tone="info">Draft not found.</Notice>;

  const mover: Mover | null = user
    ? { isAdmin: user.role === "admin", teamId: myTeamId ?? null }
    : null;
  return <Board data={data} mover={mover} userId={user?.id ?? null} />;
}

function Board({ data, mover, userId }: { data: DraftData; mover: Mover | null; userId: string | null }) {
  const { draft, match, template, teams, pool, spins } = data;
  const action = useAction();
  const teamById = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);
  const teamName = (id: string | null) => (id ? teamById.get(id)?.name ?? "A team" : "The unboxing");
  const gameById = useMemo(() => new Map(pool.map((g) => [g.id, g])), [pool]);
  const high = teamById.get(draft.high_seed_team_id ?? "");
  const low = teamById.get(draft.low_seed_team_id ?? "");
  const winners = readResult(match.result).games ?? [];

  // The newest live spin; while it turns, its step's game stays hidden.
  const latestSpin = spins.find((s) => s.status === "active") ?? null;
  const spinPending = useSpinPending(latestSpin);
  const hiddenStep = spinPending && latestSpin ? latestSpin.step_index : null;

  const { data: settings } = useLive(SETTINGS.key, SETTINGS.tables, SETTINGS.fetch);

  const step = currentStep(draft);
  const ctx = {
    draft,
    pool,
    winners,
    captainCanSpin: !!template.options?.captainCanSpin,
  };
  const isCaptainHere = !!mover && !mover.isAdmin && [draft.high_seed_team_id, draft.low_seed_team_id].includes(mover.teamId);
  const isAdmin = !!mover?.isAdmin;
  // The panic switch stops captains only; the server refuses them either way.
  const frozen = isCaptainHere && !!settings?.captains_frozen;
  // An admin who captains one of these two teams plays this draft as that
  // captain: they never see the other team's choice before it's final. Only
  // an admin with no team in the match sees both sides as they lock in.
  const playingAdmin = isAdmin && !!mover?.teamId && [draft.high_seed_team_id, draft.low_seed_team_id].includes(mover.teamId);
  const seesAll = isAdmin && !playingAdmin;

  // Lock-in steps (Block 1's secret choice, Block 2's picks).
  const lockIn = usesLockIn(template, step);
  // For an admin on a secret step: which team they're choosing for.
  const [secretFor, setSecretFor] = useState<string | null>(null);
  const agreeTeam =
    step?.type === "agree"
      ? seesAll
        ? secretFor ?? draft.high_seed_team_id
        : mover?.teamId ?? null
      : step?.acting_team_id ?? null;

  const { data: secrets } = useLive(
    MY_SECRETS.key(draft.id, userId ?? ""),
    MY_SECRETS.tables,
    (s) => MY_SECRETS.fetch(s, draft.id),
    { enabled: !!userId && (isAdmin || isCaptainHere) && lockIn }
  );
  const stepSecrets = (secrets ?? []).filter((s) => s.step_index === step?.index);

  // What the viewer can do on the current step.
  const canChoose = (gameId: string) => !!mover && !frozen && !!step && (step.type === "ban" || step.type === "pick") && !checkChoose(ctx, mover, gameId);
  const spinBlocked = mover && step?.type === "random" ? checkSpin(ctx, mover) : "no";
  const canSpin = spinBlocked === null && !spinPending && !frozen;

  const used = new Map<string, DraftStep>();
  for (const s of draft.steps) if (s.status === "done" && s.game_id && s.index !== hiddenStep) used.set(s.game_id, s);
  const available = new Set(availableGames(draft.steps, pool).map((g) => g.id));

  const onGame = (game: VoGame) => action.run(() => chooseGame(draft.id, draft.version, game.id));

  // Block 1's secret choice: its own lock-in panel for the captains (and
  // admins choosing for them), and the reveal for everyone once it's settled.
  const agreeTeamObj = agreeTeam ? teamById.get(agreeTeam) : undefined;
  const offered = availableGames(draft.steps, pool);
  const showSecretPick =
    lockIn && !!agreeTeamObj && (seesAll || ((isCaptainHere || playingAdmin) && (step?.type === "agree" || agreeTeam === mover?.teamId)));
  const secretBlocked =
    frozen
      ? "Paused by an admin"
      : showSecretPick && mover && offered[0]
      ? step?.type === "agree"
        ? checkAgree(ctx, mover, agreeTeam!, offered[0].id)
        : checkChoose(ctx, mover, offered[0].id)
      : null;
  // A lock-in pick that just settled, announced to everyone.
  const announced = (() => {
    const s = freshPick(draft.steps);
    return s && usesLockIn(template, s) ? s : null;
  })();
  const revealed = draft.steps.find((s) => s.type === "agree" && s.status === "done" && s.choices);

  const showWheel = step?.type === "random" || (latestSpin !== null && latestSpin.step_index !== null && draft.steps[latestSpin.step_index]?.status === "done");

  return (
    <div className="flex flex-col gap-6">
      <PageHeading kicker="DRAFT" title={matchLabel(match).toUpperCase()} />

      {/* Who's playing, and which way round the seeds are. */}
      <div className="flex flex-wrap items-center gap-3">
        <SeedChip team={high} label="HIGH SEED" />
        <span className="font-pixel text-[10px] text-dust">VS</span>
        <SeedChip team={low} label="LOW SEED" />
        <span className="font-pixel ml-auto text-[9px] leading-none text-dust">{template.name.toUpperCase()}</span>
      </div>

      <StatusBanner
        status={draft.status}
        step={step}
        complete={isComplete(draft.steps)}
        teamName={teamName}
        myTeamId={mover?.teamId ?? null}
        isAdmin={isAdmin}
        waitingForResults={!!step && conditionMet(step, winners) === "unknown"}
      />

      {settings?.captains_frozen && (
        <Notice tone="warn">
          Captain actions are paused{settings.freeze_reason ? `: ${settings.freeze_reason}` : "."}
        </Notice>
      )}

      {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}

      {announced && (
        <PickReveal
          key={`${announced.index}-${announced.acted_at}`}
          step={announced}
          game={gameById.get(announced.game_id ?? "")}
          team={teamById.get(announced.acting_team_id ?? "")}
        />
      )}

      {revealed && (
        <AgreeReveal
          step={revealed}
          games={pool.filter((g) => g.active || g.id === revealed.game_id || Object.values(revealed.choices ?? {}).includes(g.id))}
          teams={[high, low]}
        />
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        {/* The steps, in order. Below the games on a phone, so a captain's
            buttons come first. */}
        <Panel title="DRAFT ORDER" className="order-last lg:order-none">
          <ol className="space-y-2">
            {draft.steps.map((s) => {
              const isCurrent = step?.index === s.index;
              const game = s.game_id ? gameById.get(s.game_id) : null;
              const hidden = s.index === hiddenStep;
              return (
                <li
                  key={s.index}
                  className={cn(
                    "flex items-center gap-3 px-3 py-2.5 ring-2 ring-inset",
                    isCurrent ? "bg-void ring-signal" : "ring-hairline",
                    s.status === "skipped" && "opacity-50"
                  )}
                >
                  <span className="font-pixel w-5 shrink-0 text-[9px] text-dust">{s.index + 1}</span>
                  <TeamSwatch color={teamById.get(s.acting_team_id ?? "")?.color ?? "#9B8B74"} />
                  <span className="min-w-0 flex-1 text-sm text-bone">
                    {describeStep(s, teamName)}
                    {s.overridden_by && s.status === "done" && (
                      <span className="font-pixel ml-2 text-[7px] text-[#F2C14E]">ADMIN</span>
                    )}
                  </span>
                  <span
                    className={cn(
                      "font-pixel shrink-0 text-right text-[9px] leading-snug",
                      s.type === "ban" ? "text-[#F07050]" : "text-signal"
                    )}
                  >
                    {s.status === "skipped"
                      ? "NOT NEEDED"
                      : hidden
                        ? <span className="pixel-blink text-dust">OPENING</span>
                        : game
                          ? game.name.toUpperCase()
                          : isCurrent
                            ? <span className="pixel-blink text-dust">NOW</span>
                            : "-"}
                  </span>
                </li>
              );
            })}
          </ol>

        </Panel>

        <div className="flex min-w-0 flex-col gap-6">
          {showWheel && (
            <Panel title={`UNBOXING${step?.type === "random" && step.game ? `: GAME ${step.game}` : ""}`}>
              {latestSpin && (latestSpin.step_index === step?.index || !step || step.type !== "random") ? (
                <UnboxReel key={latestSpin.id} spin={latestSpin} />
              ) : (
                <WheelPreview games={availableGames(draft.steps, pool)} />
              )}
              {step?.type === "random" && (
                <div className="mt-4 flex justify-center">
                  {canSpin ? (
                    <PixelButton size="lg" loading={action.pending} onClick={() => action.run(() => spinStep(draft.id, draft.version))}>
                      OPEN
                    </PixelButton>
                  ) : (
                    spinBlocked &&
                    spinBlocked !== "no" &&
                    (isAdmin || isCaptainHere) && <p className="text-center text-xs text-dust">{spinBlocked}</p>
                  )}
                </div>
              )}
            </Panel>
          )}

          {showSecretPick ? (
            <SecretPick
              key={`${agreeTeam}-${step!.index}`}
              draftId={draft.id}
              games={offered}
              team={agreeTeamObj!}
              opponent={agreeTeam === draft.high_seed_team_id ? low : high}
              mine={stepSecrets.find((s) => s.team_id === agreeTeam)}
              theirs={seesAll ? stepSecrets.find((s) => s.team_id !== agreeTeam) : undefined}
              isAdmin={seesAll}
              disabledReason={secretBlocked}
              revokeMs={lockInMs(template)}
              pickLabel={step!.type === "agree" ? undefined : step!.type === "ban" ? "BAN A GAME" : `PICK GAME ${step!.game}`}
              actions={
                seesAll && step!.type === "agree" ? (
                <div className="flex gap-2">
                  {[high, low].map((t) =>
                    t ? (
                      <button
                        key={t.id}
                        onClick={() => setSecretFor(t.id)}
                        className={cn(
                          "font-pixel px-2 py-1.5 text-[8px] ring-2 ring-inset",
                          agreeTeam === t.id ? "bg-signal text-void ring-signal" : "text-bone ring-hairline"
                        )}
                      >
                        FOR {t.name.toUpperCase()}
                      </button>
                    ) : null
                  )}
                </div>
                ) : undefined
              }
            />
          ) : (
          /* The pool: every game, and what's happened to it. */
          <Panel title="GAMES">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {pool.map((g) => {
                const usedBy = used.get(g.id);
                const actionable = available.has(g.id) && canChoose(g.id) && !spinPending;
                return (
                  <button
                    key={g.id}
                    disabled={!actionable || action.pending}
                    onClick={() => onGame(g)}
                    className={cn(
                      "flex min-h-14 items-center justify-between gap-3 px-3 py-3 text-left ring-2 ring-inset",
                      actionable
                        ? "pixel-press bg-void text-bone ring-signal hover:bg-signal hover:text-void"
                        : "cursor-default text-dust ring-hairline",
                      usedBy?.type === "ban" && "line-through decoration-2",
                      !g.active && "opacity-40"
                    )}
                  >
                    <span className="text-sm">{g.name}</span>
                    <span className="font-pixel shrink-0 text-right text-[7px] leading-snug">
                      {usedBy ? (
                        usedBy.type === "ban" ? (
                          <span className="text-[#F07050]">BANNED</span>
                        ) : (
                          <span className="text-signal">G{usedBy.game}</span>
                        )
                      ) : !g.active ? (
                        "OFF"
                      ) : actionable ? (
                        step?.type === "ban" ? "BAN" : "PICK"
                      ) : null}
                    </span>
                  </button>
                );
              })}
            </div>
          </Panel>
          )}

          {/* Once games are set: what's being played, in order, and who won. */}
          {playOrder(draft.steps).length > 0 && (
            <Panel title="ORDER OF PLAY">
              <ol className="space-y-2 text-sm">
                {playOrder(draft.steps)
                  .filter((p) => p.stepIndex !== hiddenStep)
                  .map((p) => {
                    const winner = winners[p.game - 1];
                    return (
                      <li key={p.game} className="flex items-center justify-between gap-3">
                        <span className="text-bone">
                          <span className="font-pixel mr-2 text-[9px] text-dust">G{p.game}</span>
                          {gameById.get(p.gameId)?.name}
                        </span>
                        {winner && (
                          <span className="font-pixel flex items-center gap-2 text-[8px] text-signal">
                            <TeamSwatch color={teamById.get(winner)?.color ?? "#000"} />
                            {teamName(winner).toUpperCase()} WON
                          </span>
                        )}
                      </li>
                    );
                  })}
              </ol>
            </Panel>
          )}
        </div>
      </div>

      {isAdmin && <DraftAdminPanel data={data} spinPending={spinPending} />}

      <Link href="/matches" className="font-pixel self-start text-[9px] text-signal hover:underline">
        &lt; ALL MATCHES
      </Link>
    </div>
  );
}

function SeedChip({ team, label }: { team: VoTeam | undefined; label: string }) {
  return (
    <span className="flex items-center gap-2 bg-panel px-3 py-2 ring-2 ring-inset ring-hairline" style={team ? { boxShadow: `inset 0 -4px 0 ${team.color}` } : undefined}>
      <span className="font-pixel text-[7px] leading-none text-dust">{label}</span>
      <span className="text-sm text-bone">{team?.name ?? "?"}</span>
    </span>
  );
}

function StatusBanner({
  status,
  step,
  complete,
  teamName,
  myTeamId,
  isAdmin,
  waitingForResults,
}: {
  status: string;
  step: DraftStep | null;
  complete: boolean;
  teamName: (id: string | null) => string;
  myTeamId: string | null;
  isAdmin: boolean;
  waitingForResults: boolean;
}) {
  let text: string;
  let tone: "go" | "wait" | "stop" = "wait";
  if (status === "locked") {
    text = "DRAFT LOCKED";
    tone = "stop";
  } else if (status === "pending") {
    text = "NOT STARTED YET";
  } else if (status === "paused") {
    text = "PAUSED BY AN ADMIN";
    tone = "stop";
  } else if (complete || !step) {
    text = "DRAFT COMPLETE";
    tone = "go";
  } else if (step.type === "agree") {
    text = "BOTH CAPTAINS: CHOOSE IN SECRET";
    tone = myTeamId || isAdmin ? "go" : "wait";
  } else if (step.type === "random") {
    text = waitingForResults
      ? `GAME ${step.game}: WAITING FOR RESULTS`
      : `OPEN GAME ${step.game ?? ""}`.trim();
  } else if (myTeamId && step.acting_team_id === myTeamId) {
    text = `YOUR TURN: ${step.type === "ban" ? "BAN A GAME" : `PICK GAME ${step.game}`}`;
    tone = "go";
  } else {
    text = `${describeStep(step, teamName).toUpperCase()}`;
  }
  return (
    <div
      role="status"
      className={cn(
        "font-pixel px-4 py-4 text-center text-xs leading-relaxed ring-4 ring-inset sm:text-sm",
        tone === "go" && "bg-signal text-void ring-signal",
        tone === "wait" && "bg-void text-bone ring-hairline",
        tone === "stop" && "bg-void text-[#F2C14E] ring-[#F2C14E]"
      )}
    >
      {text}
    </div>
  );
}


/** The wheel as it'll be, before anyone has spun it. */
function WheelPreview({ games }: { games: VoGame[] }) {
  const spin: Pick<VoSpin, "options" | "result_index" | "nonce" | "started_at" | "duration_ms"> = {
    options: games.map((g) => ({ id: g.id, label: g.name })),
    result_index: 0,
    nonce: "preview",
    started_at: new Date(0).toISOString(),
    duration_ms: 1,
  };
  if (games.length === 0) return <p className="text-sm text-dust">No games left to open.</p>;
  return <UnboxReel spin={spin} idle={`${games.length} GAMES IN THE CASE`} />;
}
