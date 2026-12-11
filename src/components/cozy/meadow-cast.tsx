"use client";

// ============================================
// MeadowCast — the 404's critters, and the secret they keep
// ============================================
// Poke a critter and it jumps and says something (CHATTER). One of the lines
// points at the big lavender bunny; poke that one five times and it hands
// over a letter hinting at next year's theme. The words live in next-year.ts.

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CAST, HEART, Sprite } from "@/components/cozy/sprites";
import { CHATTER, KEEPER_LINES, KEEPER_NAME, NEXT_YEAR_LETTER } from "@/components/cozy/next-year";

const BUBBLE_MS = 2600;
const KEEPER_POKES = KEEPER_LINES.length + 1;

export function MeadowCast() {
  const reduceMotion = useReducedMotion();
  const [pokes, setPokes] = useState<number[]>(() => CAST.map(() => 0));
  const [bubble, setBubble] = useState<{ critter: number; text: string; id: number } | null>(null);
  const [letterOpen, setLetterOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const said = useRef(0);
  const keeper = CAST.findIndex((c) => c.name === KEEPER_NAME);

  // For the ones who open the developer tools.
  useEffect(() => {
    console.log(
      `%c🐰 ${NEXT_YEAR_LETTER.console}`,
      "background:#FFFBF2;color:#6B4E3D;border:2px solid #E8CFA9;border-radius:8px;padding:6px 10px;font-weight:bold"
    );
  }, []);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const say = (critter: number, text: string) => {
    if (timer.current) clearTimeout(timer.current);
    said.current += 1;
    setBubble({ critter, text, id: said.current });
    timer.current = setTimeout(() => setBubble(null), BUBBLE_MS);
  };

  const poke = (i: number) => {
    const count = pokes[i] + 1;
    setPokes((p) => p.map((n, k) => (k === i ? n + 1 : n)));
    if (i === keeper) {
      if (count >= KEEPER_POKES) {
        setBubble(null);
        setLetterOpen(true);
        setPokes((p) => p.map((n, k) => (k === i ? 0 : n)));
      } else {
        say(i, KEEPER_LINES[count - 1]);
      }
      return;
    }
    // Each critter walks through the lines from its own starting point.
    say(i, CHATTER[(i + count - 1) % CHATTER.length]);
  };

  return (
    <>
      {CAST.map((c, i) => (
        <div key={i} className="cozy-recolor absolute bottom-[30%] z-10 -translate-x-1/2" style={{ left: c.left }}>
          <AnimatePresence>
            {bubble?.critter === i && (
              <motion.p
                key={bubble.id}
                initial={reduceMotion ? false : { opacity: 0, y: 6, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4 }}
                className="absolute bottom-full left-1/2 mb-3 w-max max-w-[11rem] -translate-x-1/2 rounded-2xl border-2 border-[#E8CFA9] bg-[#FFFBF2] px-3 py-2 text-center text-xs font-semibold text-[#6B4E3D] shadow-[0_3px_0_#E8CFA9] sm:text-sm"
                role="status"
              >
                {bubble.text}
                {/* The bubble's tail. */}
                <span aria-hidden className="absolute top-full left-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 border-r-2 border-b-2 border-[#E8CFA9] bg-[#FFFBF2]" />
              </motion.p>
            )}
          </AnimatePresence>

          <motion.button
            type="button"
            key={pokes[i]}
            onClick={() => poke(i)}
            aria-label={`Poke the ${c.name.toLowerCase()}`}
            initial={false}
            animate={reduceMotion || pokes[i] === 0 ? undefined : { y: [0, -26, 0], scaleY: [1, 1.08, 1] }}
            transition={{ duration: 0.45, ease: "easeOut" }}
            className="block cursor-pointer rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FF8FB1]"
          >
            <Sprite rows={c.rows} palette={c.palette} className={`${c.motion} ${c.size}`} style={{ animationDelay: c.delay }} />
          </motion.button>
          {/* A soft shadow on the grass. */}
          <div aria-hidden className="mx-auto mt-0.5 h-1.5 w-3/4 rounded-full bg-[#6FBF6A]/60" />
        </div>
      ))}

      <AnimatePresence>{letterOpen && <Letter onClose={() => setLetterOpen(false)} />}</AnimatePresence>
    </>
  );
}

function Letter({ onClose }: { onClose: () => void }) {
  const reduceMotion = useReducedMotion();
  const close = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    close.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#6B4E3D]/30 p-4"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="meadow-letter-title"
        initial={reduceMotion ? false : { y: 40, rotate: -6, scale: 0.85 }}
        animate={{ y: 0, rotate: -1.5, scale: 1 }}
        exit={{ y: 20, opacity: 0 }}
        transition={{ type: "spring", stiffness: 260, damping: 18 }}
        onClick={(e) => e.stopPropagation()}
        className="relative w-[min(100%,26rem)] rounded-[1.75rem] border-4 border-[#E8CFA9] bg-[#FFFBF2] px-7 py-8 text-[#6B4E3D] shadow-[0_10px_0_#E8CFA9,0_30px_60px_rgba(107,78,61,0.25)]"
      >
        {/* The wax seal. */}
        <Sprite rows={HEART} palette={{ H: "#FF8FB1" }} className="absolute -top-5 left-1/2 w-10 -translate-x-1/2" />
        <h2
          id="meadow-letter-title"
          className="text-center text-lg font-bold sm:text-xl"
          style={{ fontFamily: "var(--font-body)", textTransform: "none", letterSpacing: "normal" }}
        >
          {NEXT_YEAR_LETTER.title}
        </h2>
        <div className="mt-4 space-y-3 text-sm leading-relaxed sm:text-base">
          {NEXT_YEAR_LETTER.body.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
        <p className="mt-5 text-right text-sm font-semibold italic">{NEXT_YEAR_LETTER.signoff}</p>
        {/* The arcade stamp: the one bit of the old cabinet the bunnies kept. */}
        <div className="mx-auto mt-5 w-max -rotate-2 bg-[#050505] px-4 py-3 text-center font-pixel shadow-[0_0_0_3px_#16BA9F]">
          <p className="text-[11px] text-[#38C5AD] [text-shadow:2px_0_#E94560,-2px_0_#2B6FF1] sm:text-xs">{NEXT_YEAR_LETTER.stamp[0]}</p>
          <p className="cozy-blink mt-2 text-[9px] text-[#E9DEC1] sm:text-[10px]">{NEXT_YEAR_LETTER.stamp[1]}</p>
        </div>
        <div className="mt-6 text-center">
          <button
            ref={close}
            type="button"
            onClick={onClose}
            className="rounded-full bg-[#8EDCB5] px-6 py-2.5 text-sm font-bold text-[#2F5D47] shadow-[0_4px_0_#5FB98E] active:translate-y-1 active:shadow-none"
          >
            Fold it back up
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
