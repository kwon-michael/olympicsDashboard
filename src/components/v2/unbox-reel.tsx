"use client";

// ============================================
// UnboxReel — the case-opening reel, drawn from a spin row and the clock
// ============================================
// Nothing here decides anything. The server wrote the result into the row
// before the reel started; this draws where the reel is at this moment (see
// lib/vo/spin.ts), so a phone, the admin's laptop and the stream all show the
// same strip at the same time and stop on the same card.

import { reelItems, REEL_START, REEL_LENGTH, cardAt, spinFrame, type SpinTiming } from "@/lib/vo/spin";
import { useServerNow } from "@/lib/vo/use-server-clock";
import { cn } from "@/lib/utils";

/** Each option's colour: the bar under its card, like an item's rarity. */
const RARITY = ["#2B6FF1", "#A35BE8", "#E4572E", "#F2C14E", "#16BA9F", "#E9DEC1", "#38C5AD", "#F07050"];
/** Card width in px. The strip moves in whole-card units times this. */
const CARD = 132;

export function UnboxReel({
  spin,
  className,
  idle,
}: {
  spin: SpinTiming;
  className?: string;
  /** A still reel, before any spin: shows the options, doesn't move. */
  idle?: string;
}) {
  const end = idle ? null : Date.parse(spin.started_at) + spin.duration_ms;
  const now = useServerNow(end);
  const n = Math.max(spin.options.length, 1);
  const frame = idle ? { position: REEL_START, phase: "idle" as const, progress: 0 } : spinFrame(spin, now);
  const items = idle ? Array.from({ length: REEL_LENGTH }, (_, i) => i % n) : reelItems(spin);
  const under = cardAt(frame.position);
  const showing = spin.options[items[under]];
  const landed = frame.phase === "done";

  return (
    <div className={cn("space-y-4", className)}>
      <div
        className="relative h-36 overflow-hidden bg-void ring-2 ring-inset ring-hairline"
        style={{
          maskImage: "linear-gradient(90deg, transparent, #000 18%, #000 82%, transparent)",
          WebkitMaskImage: "linear-gradient(90deg, transparent, #000 18%, #000 82%, transparent)",
        }}
        role="img"
        aria-label={landed ? `Unboxed: ${showing?.label}` : "Unboxing reel"}
      >
        {/* The strip starts at the middle of the window; moving it left by
            `position` cards puts that point of the strip under the marker. */}
        <div
          className="absolute top-3 left-1/2 flex"
          style={{ transform: `translateX(${-frame.position * CARD}px)`, willChange: "transform" }}
        >
          {items.map((optionIndex, i) => {
            const o = spin.options[optionIndex];
            const color = RARITY[optionIndex % RARITY.length];
            const winner = landed && i === under;
            return (
              <div key={i} className="shrink-0 px-1" style={{ width: CARD }}>
                <div
                  className={cn(
                    "flex h-28 flex-col justify-between bg-panel ring-2 ring-inset ring-hairline transition-[opacity,transform] duration-500",
                    landed && !winner && "opacity-30",
                    winner && "scale-105"
                  )}
                  style={winner ? { boxShadow: `0 0 28px 6px ${color}88`, outline: `2px solid ${color}` } : undefined}
                >
                  <span className="font-pixel flex flex-1 items-center justify-center px-2 text-center text-[9px] leading-relaxed text-bone">
                    {o?.label.toUpperCase()}
                  </span>
                  <span className="block h-2" style={{ backgroundColor: color }} />
                </div>
              </div>
            );
          })}
        </div>

        {/* The marker. */}
        <div aria-hidden className="pointer-events-none absolute inset-y-0 left-1/2 w-1 -translate-x-1/2 bg-[#F2C14E]" />
        <div
          aria-hidden
          className="pointer-events-none absolute top-0 left-1/2 h-0 w-0 -translate-x-1/2 border-x-8 border-t-8 border-x-transparent border-t-[#F2C14E]"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute bottom-0 left-1/2 h-0 w-0 -translate-x-1/2 border-x-8 border-b-8 border-x-transparent border-b-[#F2C14E]"
        />
      </div>

      <p
        aria-live="polite"
        className={cn(
          "font-pixel min-h-[1.5em] text-center text-xs leading-relaxed sm:text-sm",
          landed ? "text-signal" : "text-dust"
        )}
      >
        {frame.phase === "idle" && idle}
        {frame.phase === "waiting" && <span className="pixel-blink">OPENING...</span>}
        {frame.phase === "spinning" && (showing?.label ?? "").toUpperCase()}
        {landed && <>&gt; {(showing?.label ?? "").toUpperCase()}</>}
      </p>
    </div>
  );
}

/** True while the reel for `spin` is still moving (or about to). */
export function useSpinPending(spin: Pick<SpinTiming, "started_at" | "duration_ms"> | null): boolean {
  const end = spin ? Date.parse(spin.started_at) + spin.duration_ms : null;
  const now = useServerNow(end);
  return end !== null && now < end;
}
