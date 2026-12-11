import type { Metadata } from "next";
import Link from "next/link";
import { BACK_ROW, BUNNY, BUNNY_COLOURS, FLOWER, FLOWER_COLOURS, FLOWERS, HEART, Sprite } from "@/components/cozy/sprites";
import { MeadowCast } from "@/components/cozy/meadow-cast";
import "@/components/cozy/cozy.css";

// ============================================
// 404 — the cozy village
// ============================================
// A soft pastel meadow, with the arcade flickering through it every few
// seconds (scanlines, the pixel 404, a HUD hinting at '27). Rounded everything,
// and a crowd of pixel critters (mostly bunnies) idling on the grass. The
// critters are originals (components/cozy/sprites.tsx), and poking them leads
// to a letter about next year (components/cozy/meadow-cast.tsx). The
// animations are in components/cozy/cozy.css, and they sit still for
// anyone who prefers reduced motion.

export const metadata: Metadata = {
  title: "Page not found | Virtualympics™",
};

export default function NotFound() {
  return (
    <main className="cozy-404 relative flex min-h-svh flex-col overflow-hidden bg-gradient-to-b from-[#BFE7FF] via-[#E6F6FF] to-[#FFF4E2] font-[family-name:var(--font-body)] text-[#6B4E3D]">
      {/* The arcade's HUD, faint until the signal drops in. */}
      <div aria-hidden className="cozy-hud absolute top-4 left-4 z-20 font-pixel text-[9px] leading-relaxed text-[#050505] sm:top-6 sm:left-6 sm:text-[11px]">
        <p>1UP <span className="text-[#E94560]">000404</span></p>
        <p>NEXT STAGE <span className="text-[#16BA9F]">&apos;27</span></p>
      </div>

      {/* The sun, and clouds drifting across. */}
      <div aria-hidden className="absolute top-10 right-[8%] h-20 w-20 sm:h-28 sm:w-28">
        <div className="h-full w-full rounded-full bg-[#FFE48A] shadow-[0_0_60px_20px_rgba(255,228,138,0.55)]" />
        {/* In the glitch it turns into a hard-edged pixel coin. */}
        <div className="cozy-glitch cozy-pixel-sun absolute inset-0 bg-[#F5A623]">
          <div className="cozy-pixel-sun absolute inset-[22%] bg-[#FFD166]" />
        </div>
      </div>
      {[
        { top: "8%", size: "h-12 w-36", delay: "-50s", duration: "60s" },
        { top: "20%", size: "h-10 w-28", delay: "-48s", duration: "75s" },
        { top: "32%", size: "h-14 w-44", delay: "-25s", duration: "90s" },
      ].map((c, i) => (
        <div
          key={i}
          aria-hidden
          className={`cozy-cloud absolute ${c.size} rounded-full bg-white/90`}
          style={{ top: c.top, animationDelay: c.delay, animationDuration: c.duration }}
        >
          <span className="absolute -top-1/2 left-1/4 h-full w-1/2 rounded-full bg-white/90" />
        </div>
      ))}

      {/* Floating hearts. */}
      {["22%", "58%", "78%"].map((left, i) => (
        <Sprite
          key={left}
          rows={HEART}
          palette={{ H: ["#FF9EB5", "#C7B5FF", "#FFB38A"][i] }}
          className="cozy-float absolute bottom-[34%] w-5 opacity-80 sm:w-6"
          style={{ left, animationDelay: `${i * 1.7}s` }}
        />
      ))}

      {/* The sign. */}
      <section className="relative z-10 mx-auto flex w-[min(92%,30rem)] flex-1 flex-col pt-[12vh] text-center">
        <div className="rounded-[2rem] border-4 border-[#E8CFA9] bg-[#FFFBF2] px-6 py-8 shadow-[0_10px_0_#E8CFA9,0_24px_40px_rgba(107,78,61,0.15)] sm:px-10">
          {/* The 404 glitches into the arcade's pixel face now and then. */}
          <div className="relative">
            <p className="cozy-jitter text-6xl font-extrabold tracking-tight text-[#FF8FB1] sm:text-7xl">404</p>
            <p
              aria-hidden
              className="cozy-glitch absolute inset-x-0 -inset-y-1 flex items-center justify-center bg-[#050505] font-pixel text-4xl text-[#38C5AD] [text-shadow:4px_0_#E94560,-4px_0_#2B6FF1] sm:text-5xl"
            >
              404
            </p>
          </div>
          {/* The site's headings are uppercase display type (globals.css); this
              page's are soft, set inline so they win over that. */}
          <h1
            className="mt-3 text-xl font-bold sm:text-2xl"
            style={{ fontFamily: "var(--font-body)", textTransform: "none", letterSpacing: "normal" }}
          >Oh no, this page looks different!</h1>
          <p className="mt-2 text-sm text-[#9C7E68] sm:text-base">The bunnies looked everywhere. This page isn&apos;t here.</p>
          <Link
            href="/"
            className="mt-6 inline-block rounded-full bg-[#8EDCB5] px-7 py-3 text-sm font-bold text-[#2F5D47] shadow-[0_5px_0_#5FB98E] transition-transform hover:-translate-y-0.5 active:translate-y-1 active:shadow-none sm:text-base"
          >
            Hop back home
          </Link>
        </div>
        {/* The signpost it hangs on. */}
        <div aria-hidden className="mx-auto -mb-6 min-h-10 w-4 flex-1 bg-[#C9A27A]" />
      </section>

      {/* The meadow. */}
      <div className="relative h-[30vh] min-h-52">
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-[70%] rounded-t-[50%_2.5rem] bg-[#A8E6A1]" />
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-[45%] bg-[#93D98C]" />
        {/* In the glitch the grass becomes the arcade floor: black, with a teal grid. */}
        <div aria-hidden className="cozy-glitch cozy-arcade-floor absolute inset-x-0 bottom-0 h-[70%]" />

        {/* The flowers and back row, recoloured in the glitch (the front row does it in MeadowCast). */}
        <div aria-hidden className="cozy-recolor pointer-events-none absolute inset-0">
        {FLOWERS.map((left, i) => (
          <Sprite
            key={left}
            rows={FLOWER}
            palette={{ P: FLOWER_COLOURS[i % FLOWER_COLOURS.length], Y: "#FFE680", G: "#5FB06A" }}
            className="cozy-sway absolute bottom-[12%] w-5 sm:w-7"
            style={{ left, animationDelay: `${i * 0.35}s` }}
          />
        ))}

        {/* A row of little bunnies further back. */}
        {BACK_ROW.map((b, i) => (
          <Sprite
            key={`back-${i}`}
            rows={BUNNY}
            palette={BUNNY_COLOURS[i % BUNNY_COLOURS.length]}
            className="cozy-hop absolute bottom-[62%] w-8 opacity-90 sm:w-10"
            style={{ left: b.left, animationDelay: b.delay }}
          />
        ))}
        </div>

        <MeadowCast />
      </div>

      {/* The arcade flickering through: scanlines, and a bright band rolling down the screen. */}
      <div aria-hidden className="cozy-glitch cozy-scanlines pointer-events-none absolute inset-0 z-30" />
      <div aria-hidden className="cozy-band pointer-events-none absolute inset-x-0 top-0 z-30 h-3 bg-[#16BA9F]/70 mix-blend-screen" />
    </main>
  );
}
