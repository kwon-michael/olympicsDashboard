"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { PixelIcon } from "@/components/v2/pixel-icons";
import { PixelButton } from "@/components/v2/ui";
import { scoreOf, type Death, type Run } from "@/lib/torch/engine";
import { beginRun, finishRun, requestRun } from "@/lib/vo/actions/prelim";
import type { PrelimState } from "@/lib/vo/prelim";
import { cn } from "@/lib/utils";
import { TorchGame } from "./game";
import { TorchSound } from "./sound";

const DEATHS: Record<Death, string> = {
  hit: "YOU HIT A WALL",
  fell: "MIND THE GAP",
  flame: "YOUR TORCH WENT OUT",
  burned: "OUCH, THAT ONE WAS HOT",
  flare: "INCOMING! YOU GOT FLARED",
  time: "OKAY, YOU CAN STOP NOW",
};

/** The score shows this many digits, arcade-style. */
const SCORE_DIGITS = 6;
/** The torch meter's segments. */
const METER_CELLS = 20;

/** Long enough that mashing jump as you die doesn't start the next run. */
const RESTART_MS = 600;

interface Result {
  score: number;
  death: Death;
  save: "saving" | "saved" | "newBest" | "practice" | "failed";
  error?: string;
}

type Deal = { runId: string; seed: number } | null;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Keeps trying through a dropped connection. Null if it never got there. */
async function insist<T>(call: () => Promise<T>, tries = 4): Promise<T | null> {
  for (let i = 0; i < tries; i++) {
    try {
      return await call();
    } catch {
      await wait(800 * (i + 1));
    }
  }
  return null;
}

/**
 * The game and its scores. `best` is the player's best so far, and `state`
 * says whether scores count: if not, the game still plays and nothing's saved.
 */
export function TorchRun({ best, state }: { best: number; state: PrelimState }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scoreEl = useRef<HTMLSpanElement>(null);
  const flameEl = useRef<HTMLDivElement>(null);
  const zerosEl = useRef<HTMLSpanElement>(null);
  const lit = useRef(-1);
  const boostEl = useRef<HTMLSpanElement>(null);
  const mirrorEl = useRef<HTMLSpanElement>(null);
  const game = useRef<TorchGame | null>(null);
  const sound = useRef<TorchSound | null>(null);

  const [phase, setPhase] = useState<"ready" | "running" | "over">("ready");
  const [result, setResult] = useState<Result | null>(null);
  const [myBest, setMyBest] = useState(0);
  const [muted, setMuted] = useState(false);
  /** undefined while the next course is on its way; null = it won't count. */
  const [deal, setDeal] = useState<Deal | undefined>(undefined);
  const current = useRef<{ deal: Deal; begun: Promise<unknown> }>({ deal: null, begun: Promise.resolve() });
  const overAt = useRef(0);

  const getDeal = useCallback(async () => {
    const res = await insist(requestRun, 2);
    setDeal(res?.ok ? res.data : null);
  }, []);

  // The first course, and another when scores open or close.
  useEffect(() => {
    let live = true;
    void insist(requestRun, 2).then((res) => live && setDeal(res?.ok ? res.data : null));
    return () => {
      live = false;
    };
  }, [state]);

  const save = useCallback(async (run: Run, inputs: number[]) => {
    const { deal: played, begun } = current.current;
    if (!played) return;
    await begun;
    const res = await insist(() => finishRun(played.runId, inputs));
    // A conflict here means an earlier try did get through.
    const ok = res?.ok || (!!res && res.code === "conflict");
    if (res?.ok) setMyBest((b) => Math.max(b, res.data.best));
    // By now the next run may be going, or over: only touch this one's result.
    setResult((r) =>
      r && r.save === "saving" && current.current.deal === played
        ? {
            ...r,
            save: ok ? (res.ok && res.data.newBest ? "newBest" : "saved") : "failed",
            error: res && !res.ok ? res.error : undefined,
          }
        : r
    );
  }, []);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const beeps = new TorchSound();
    sound.current = beeps;
    const g = new TorchGame(el, beeps, {
      onHud: (score, flame, boosts, mirror) => {
        const digits = String(score);
        if (scoreEl.current) scoreEl.current.textContent = digits;
        if (zerosEl.current) zerosEl.current.textContent = "0".repeat(Math.max(0, SCORE_DIGITS - digits.length));
        if (boostEl.current) boostEl.current.textContent = boosts ? `x${boosts}` : "";
        if (mirrorEl.current) mirrorEl.current.textContent = mirror ? `MIRROR ${mirror}` : "";
        // The meter only repaints when a cell goes out.
        const cells = Math.ceil(flame * METER_CELLS);
        if (flameEl.current && cells !== lit.current) {
          lit.current = cells;
          const low = flame < 0.25;
          Array.from(flameEl.current.children).forEach((cell, i) => {
            (cell as HTMLElement).style.backgroundColor =
              i >= cells ? "#1D1710" : low ? "#E4572E" : i === cells - 1 ? "#F58A2E" : "#F2C14E";
          });
        }
      },
      onDeath: (run, inputs) => {
        overAt.current = performance.now();
        setResult({ score: scoreOf(run), death: run.dead!, save: current.current.deal ? "saving" : "practice" });
        setPhase("over");
        void save(run, inputs);
      },
    });
    game.current = g;
    const sizes = new ResizeObserver(() => g.resize());
    sizes.observe(el);
    const t = setTimeout(() => setMuted(beeps.muted));
    return () => {
      clearTimeout(t);
      sizes.disconnect();
      g.destroy();
      beeps.close();
    };
  }, [save]);

  const start = useCallback(() => {
    if (deal === undefined || performance.now() - overAt.current < RESTART_MS) return;
    const begun = deal ? insist(() => beginRun(deal.runId)) : Promise.resolve();
    current.current = { deal, begun };
    game.current?.start(deal?.seed ?? 1 + Math.floor(Math.random() * (2 ** 31 - 2)));
    setPhase("running");
    setResult(null);
    if (deal) {
      setDeal(undefined);
      void begun.then(getDeal);
    } else if (state === "open") {
      // The last try for a course failed: have another go for the next run.
      void getDeal();
    }
  }, [deal, getDeal, state]);

  const press = useCallback(
    (down: boolean, duck = false) => {
      game.current?.press(down, duck);
      // Ducking doesn't start a run.
      if (!down || duck) return;
      sound.current?.unlock();
      if (phase !== "running") start();
    },
    [phase, start]
  );

  // Which finger is on which button, so lifting one lets go of only that one.
  const fingers = useRef(new Map<number, boolean>());

  useEffect(() => {
    // Ctrl is a game key here, so jump still works while it's held. Not W,
    // though: Ctrl+W closes the tab.
    const isJump = (e: KeyboardEvent) =>
      (e.code === "Space" || e.code === "ArrowUp" || (e.code === "KeyW" && !e.ctrlKey)) && !e.metaKey && !e.altKey;
    const isDuck = (e: KeyboardEvent) =>
      e.code === "ControlLeft" || e.code === "ControlRight" || e.code === "ArrowDown" || (e.code === "KeyS" && !e.ctrlKey && !e.metaKey);
    const down = (e: KeyboardEvent) => {
      const jump = isJump(e);
      if ((!jump && !isDuck(e)) || (e.target as HTMLElement).closest?.("button, a, input, select, textarea")) return;
      e.preventDefault();
      if (!e.repeat) press(true, !jump);
    };
    const up = (e: KeyboardEvent) => {
      if (isJump(e)) press(false);
      else if (isDuck(e)) press(false, true);
    };
    const lift = (e: PointerEvent) => {
      const duck = fingers.current.get(e.pointerId);
      fingers.current.delete(e.pointerId);
      press(false, duck ?? false);
    };
    const release = () => {
      fingers.current.clear();
      press(false);
      press(false, true);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("pointerup", lift);
    window.addEventListener("pointercancel", lift);
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("pointerup", lift);
      window.removeEventListener("pointercancel", lift);
      window.removeEventListener("blur", release);
    };
  }, [press]);

  const onPointerDown = (duck: boolean) => (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    // Otherwise a link that still has focus would keep the space bar.
    (document.activeElement as HTMLElement | null)?.blur?.();
    fingers.current.set(e.pointerId, duck);
    press(true, duck);
  };
  const toggleMute = () => {
    sound.current?.setMuted(!muted);
    setMuted(!muted);
  };

  const top = Math.max(best, myBest);
  const go = deal === undefined ? "ONE SEC..." : phase === "over" ? "TAP OR HIT SPACE TO GO AGAIN" : "TAP OR HIT SPACE TO RUN";

  return (
    <div className="flex flex-col gap-3">
      <div className="pixel-box relative m-1 bg-void">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b-4 border-hairline px-3 py-3 sm:flex-nowrap sm:px-4">
          <p className="font-pixel flex-1 text-sm leading-none text-bone tabular-nums sm:flex-none sm:text-lg">
            <span className="sr-only">Score </span>
            <span ref={zerosEl} className="text-[#3A3226]" aria-hidden>
              {"0".repeat(SCORE_DIGITS - 1)}
            </span>
            <span ref={scoreEl}>0</span>
            <span ref={boostEl} className="ml-2 align-middle text-[9px] text-[#D58CF5] sm:text-[11px]" title="Boosts" />
            <span ref={mirrorEl} className="ml-2 align-middle text-[9px] text-[#5CD6F0] sm:text-[11px]" title="Mirrored: distance counts double" />
          </p>
          <div className="order-last flex w-full min-w-0 items-center gap-2 sm:order-none sm:w-auto sm:flex-1" role="img" aria-label="Torch">
            <PixelIcon name="flame" className="h-3.5 w-3.5 shrink-0 text-[#F58A2E]" />
            <div ref={flameEl} className="flex h-3 flex-1 gap-[2px]">
              {Array.from({ length: METER_CELLS }, (_, i) => (
                <span key={i} className="h-full flex-1 bg-[#F2C14E]" />
              ))}
            </div>
          </div>
          <p className="font-pixel text-[9px] leading-none text-dust sm:text-[11px]">
            BEST <span className="text-signal">{top || "-"}</span>
          </p>
          <PixelButton size="sm" variant="ghost" onClick={toggleMute} className="px-1" aria-pressed={!muted} aria-label="Sound" title={muted ? "Sound off" : "Sound on"}>
            <PixelIcon name={muted ? "speakerOff" : "speaker"} className="h-4 w-4" />
          </PixelButton>
        </div>

        <div
          className="relative cursor-pointer touch-none select-none [-webkit-touch-callout:none]"
          onPointerDown={onPointerDown(false)}
          onContextMenu={(e) => e.preventDefault()}
        >
          <canvas
            ref={canvas}
            className="block aspect-[8/5] w-full [image-rendering:pixelated]"
            aria-label="Torch Run: jump with a tap, a click or the space bar, and duck with Ctrl"
          />
          {phase !== "running" && (
            <div className="font-pixel absolute inset-x-0 top-0 flex h-[70%] flex-col items-center justify-center gap-3 px-4 text-center [text-shadow:2px_2px_0_#050505,-1px_-1px_0_#050505] sm:gap-5">
              {phase === "over" && result ? (
                <>
                  <p className="text-[9px] leading-relaxed text-[#F07050] sm:text-sm">{DEATHS[result.death]}</p>
                  <p className="text-2xl leading-none text-bone sm:text-5xl">{result.score}</p>
                  <SaveLine result={result} />
                </>
              ) : (
                <>
                  <p className="text-base leading-none text-bone sm:text-3xl">TORCH RUN</p>
                  <p className="text-[8px] leading-[1.9] text-dust sm:text-[11px]">
                    HOLD TO JUMP HIGHER
                    <br />
                    CTRL TO DUCK, OR LUNGE IN THE AIR
                    <br />
                    GRAB EMBERS OR YOUR TORCH GOES OUT
                  </p>
                </>
              )}
              {phase === "ready" && deal === null && state === "open" && (
                <p className="text-[8px] leading-relaxed text-[#F07050] sm:text-[11px]">SCORES AREN&apos;T SAVING RIGHT NOW</p>
              )}
              <p className="pixel-blink text-[8px] leading-relaxed text-signal sm:text-xs">{go}</p>
            </div>
          )}
        </div>
      </div>

      {/* Somewhere to put your thumbs that isn't over the game. */}
      <div className="hidden gap-0 pointer-coarse:flex">
        {[true, false].map((duck) => (
          <div
            key={String(duck)}
            className={cn(
              "font-pixel m-1 flex h-32 touch-none items-center justify-center bg-panel text-xs text-dust ring-2 ring-hairline select-none ring-inset",
              "active:bg-signal active:text-void [-webkit-touch-callout:none]",
              duck ? "w-2/5" : "flex-1"
            )}
            onPointerDown={onPointerDown(duck)}
            onContextMenu={(e) => e.preventDefault()}
          >
            {duck ? "DUCK" : phase === "running" ? "JUMP" : "GO"}
          </div>
        ))}
      </div>
    </div>
  );
}

function SaveLine({ result }: { result: Result }) {
  const [text, tone] = {
    saving: ["SAVING...", "text-dust"],
    saved: ["SAVED", "text-dust"],
    newBest: ["NEW BEST!", "pixel-blink text-[#F2C14E]"],
    practice: ["JUST PRACTICE, NOT SAVED", "text-dust"],
    failed: [result.error?.toUpperCase() ?? "COULDN'T SAVE THAT ONE", "text-[#F07050]"],
  }[result.save];
  return (
    <p role="status" className={cn("text-[8px] leading-relaxed sm:text-xs", tone)}>
      {text}
    </p>
  );
}
