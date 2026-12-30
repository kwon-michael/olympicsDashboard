"use client";

// ============================================
// /play — Torch Run, the prelim
// ============================================
// Any signed-in account can play (the middleware sends everyone else to sign
// in). Outside the prelim's times the game still runs, unsaved. The top six
// are marked on the board; picking captains is an admin's job.

import { useEffect, useState } from "react";
import { TorchRun } from "@/components/v2/torch/torch-run";
import { EmptyState, LoadingBlock, Notice, PageHeading, Panel } from "@/components/v2/ui";
import { useAppStore } from "@/lib/store";
import { formatWhen } from "@/lib/vo/format";
import { useLive } from "@/lib/vo/live";
import { CAPTAIN_SPOTS, prelimState, type RankedBest } from "@/lib/vo/prelim";
import { PRELIM, SETTINGS } from "@/lib/vo/queries";
import { useTorchVisible } from "@/lib/vo/use-torch-visible";
import { cn } from "@/lib/utils";

export default function PlayPage() {
  const me = useAppStore((s) => s.user?.id);
  const { data: settings } = useLive(SETTINGS.key, SETTINGS.tables, SETTINGS.fetch);
  const { data: ranking, isLoading, error } = useLive(PRELIM.key, PRELIM.tables, PRELIM.fetch);

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 5_000);
    return () => clearInterval(t);
  }, []);

  const state = prelimState(settings, now);
  const mine = ranking?.find((r) => r.user_id === me);
  const visible = useTorchVisible();
  const isAdmin = useAppStore((s) => s.user?.role === "admin");

  if (!visible) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
        <PageHeading kicker="THE PRELIM" title="TORCH RUN" />
        <EmptyState sprite="runner" title="NOT OPEN YET">
          Torch Run isn&apos;t out yet. Check back soon.
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <PageHeading kicker="THE PRELIM" title="TORCH RUN">
        {settings && (
          <span className={cn(state !== "open" && "text-[#F2C14E]")}>
            {state === "soon" && <>Scores start counting {formatWhen(settings.prelim_opens_at!)}. Get some practice in.</>}
            {state === "closed" && <>Scores are closed, but you can still play for fun.</>}
            {state === "open" && settings.prelim_closes_at && (
              <>You&apos;ve got until {formatWhen(settings.prelim_closes_at)}.</>
            )}
          </span>
        )}
      </PageHeading>

      <div className="flex flex-col gap-8">
        {isAdmin && settings?.torch_hidden && (
          <Notice tone="warn">Hidden from players. Only admins can see this page. Show it on the PRELIM tab.</Notice>
        )}
        <TorchRun best={mine?.score ?? 0} state={state} />
        <HowToPlay />

        <Panel title="LEADERBOARD" actions={mine && <span className="font-pixel text-[10px] leading-none text-signal">YOU&apos;RE #{mine.rank}</span>}>
          {error ? (
            <Notice>Couldn&apos;t load the leaderboard.</Notice>
          ) : isLoading || !ranking ? (
            <LoadingBlock />
          ) : ranking.length === 0 ? (
            <p className="py-4 text-sm text-dust">Nobody&apos;s on the board yet. Go on then.</p>
          ) : (
            <Board ranking={ranking} me={me} />
          )}
        </Panel>
      </div>
    </div>
  );
}

/** The basics, one line each. */
const HOW_TO: [string, string, string][] = [
  ["JUMP", "text-signal", "Space or tap. Hold to go higher."],
  ["DUCK", "text-signal", "Ctrl, or the DUCK pad. In the air, it lunges you forward."],
  ["EMBERS", "text-[#F58A2E]", "Grab them to keep your torch lit."],
  ["STARS", "text-[#F2C14E]", "+120 points."],
  ["BOLTS", "text-[#D58CF5]", "Faster for the rest of the run."],
  ["MIRRORS", "text-[#5CD6F0]", "Flip the world for 10 seconds, or flip it back. Distance counts double while flipped."],
  ["AVOID", "text-[#F07050]", "Walls, pits, pipes, flares and red-hot platforms. Platforms bump your head."],
];

function HowToPlay() {
  return (
    <Panel title="HOW TO PLAY">
      <dl className="grid gap-x-6 gap-y-2.5 text-sm sm:grid-cols-[auto_1fr]">
        {HOW_TO.map(([term, tone, text]) => (
          <div key={term} className="contents">
            <dt className={cn("font-pixel text-[10px] leading-5", tone)}>{term}</dt>
            <dd className="mb-1 text-bone/90 sm:mb-0">{text}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

function Board({ ranking, me }: { ranking: RankedBest[]; me?: string }) {
  return (
    <ol>
      {ranking.map((r, i) => (
        <li key={r.user_id}>
          <div
            className={cn(
              "flex items-center gap-4 border-b-2 border-hairline px-2 py-3",
              r.user_id === me && "bg-signal/15"
            )}
          >
            <span className={cn("font-pixel w-8 shrink-0 text-xs leading-none", i < CAPTAIN_SPOTS ? "text-[#F2C14E]" : "text-dust")}>
              {r.rank}
            </span>
            <span className="min-w-0 flex-1 truncate text-sm text-bone">{r.player_name}</span>
            <span className="hidden text-xs text-dust sm:inline">
              {r.runs} run{r.runs === 1 ? "" : "s"}
            </span>
            <span className="font-pixel w-16 shrink-0 text-right text-xs leading-none text-bone">{r.score}</span>
          </div>
          {i === CAPTAIN_SPOTS - 1 && (
            <p className="font-pixel flex items-center gap-3 py-2 text-[9px] leading-none text-[#F2C14E]">
              <span className="h-0.5 flex-1 bg-[#F2C14E]" aria-hidden />
              TOP {CAPTAIN_SPOTS}
              <span className="h-0.5 flex-1 bg-[#F2C14E]" aria-hidden />
            </p>
          )}
        </li>
      ))}
    </ol>
  );
}
