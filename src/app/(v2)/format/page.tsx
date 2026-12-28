"use client";

// ============================================
// /format — how the whole week works
// ============================================
// Public. The words come from lib/vo/event-format.ts; the game lists and point
// values come live from vo_games and vo_earners, so they match what's scored.

import Link from "next/link";
import type { ReactNode } from "react";
import { PageHeading, Panel } from "@/components/v2/ui";
import { PixelIcon } from "@/components/v2/pixel-icons";
import { useLive } from "@/lib/vo/live";
import { EVENT_INFO } from "@/lib/vo/queries";
import type { VoEarner, VoGame } from "@/lib/vo/types";
import {
  BLOCKS,
  BONUSES,
  CAPTAINS_DRAFT,
  CONDUCT,
  CONDUCT_NOTES,
  DUEL_FACTS,
  DUEL_STEPS,
  EVENT,
  FINALS,
  FORMAT_NOTE,
  SHORT_HANDED,
  SHORT_TEAM,
  HEADLINE_POINTS,
  HOW_IT_WORKS,
  SCHEDULE,
} from "@/lib/vo/event-format";

function signed(n: number | undefined) {
  if (n === undefined) return "–";
  return n > 0 ? `+${n}` : `${n}`;
}

/** A section that folds away: click its title to close it, again to open it. */
function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <details id={id} open className="group scroll-mt-24">
      <summary className="mb-5 flex cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
        <h2 className="text-sm leading-none text-bone sm:text-lg">
          <span className="text-signal-deep" aria-hidden>
            &gt;{" "}
          </span>
          {title}
        </h2>
        <span className="font-pixel ml-auto text-[8px] leading-none text-dust group-hover:text-signal sm:text-[9px]" aria-hidden>
          <span className="group-open:hidden">▸ SHOW</span>
          <span className="hidden group-open:inline">▾ HIDE</span>
        </span>
      </summary>
      {children}
    </details>
  );
}

function Chip({ children }: { children: ReactNode }) {
  return (
    <span className="inline-block border-2 border-hairline px-2 py-1 text-xs uppercase tracking-wide text-bone">
      {children}
    </span>
  );
}

export default function FormatPage() {
  const { data } = useLive(EVENT_INFO.key, EVENT_INFO.tables, EVENT_INFO.fetch);
  const earners = new Map<string, VoEarner>((data?.earners ?? []).map((e) => [e.key, e]));
  const games: VoGame[] = (data?.games ?? []).filter((g) => g.active);
  const pts = (key: string) => earners.get(key)?.points;
  const best = (keys: string[]) => {
    const vals = keys.map(pts).filter((v): v is number => v !== undefined);
    return vals.length ? Math.max(...vals) : undefined;
  };
  const duelPool = games.filter((g) => g.category === "duel");

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <PageHeading kicker="EVENT FORMAT" title={`${EVENT.name}*`}>
        <p>
          <span className="text-gold">*</span> {FORMAT_NOTE}
        </p>
      </PageHeading>

      <div className="flex flex-col gap-14">
        {/* Hero */}
        <div className="flex flex-col gap-4">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-2xl font-semibold text-bone sm:text-4xl">{EVENT.dates}</p>
              <p className="mt-1 text-xs tracking-widest text-dust sm:text-sm">{EVENT.tagline}</p>
            </div>
            <PixelIcon name="trophy" className="h-14 w-14 shrink-0 text-gold sm:h-20 sm:w-20" />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {EVENT.stats.map((s, i) => (
              <div
                key={s.label}
                className={`pixel-box m-1 p-4 ${i === EVENT.stats.length - 1 ? "bg-navy" : "bg-panel"}`}
              >
                <p className="font-pixel text-xl leading-none text-bone sm:text-2xl">{s.value}</p>
                <p className="mt-3 text-xs tracking-widest text-dust">{s.label}</p>
              </div>
            ))}
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {EVENT.where.map((w) => (
              <p key={w.strong} className="pixel-box m-1 bg-panel px-4 py-3 text-xs tracking-wide text-dust sm:text-sm">
                <strong className="text-bone">{w.strong}</strong> · {w.rest}
              </p>
            ))}
          </div>
        </div>

        {/* Schedule */}
        <Section id="schedule" title="SCHEDULE">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-7">
            {SCHEDULE.map((d) => {
              const inner = (
                <>
                  <PixelIcon
                    name={d.sprite}
                    className={`h-7 w-7 ${d.highlight ? "text-gold" : "text-beacon-bright"}`}
                  />
                  <div className="mt-auto pt-6">
                    <p className="font-pixel text-[8px] leading-none text-signal">{d.tag}</p>
                    <p className="mt-2 text-sm font-semibold leading-tight text-bone">{d.label}</p>
                  </div>
                  <p className="mt-3 border-t-2 border-hairline pt-2 text-xs tracking-widest text-dust">
                    {d.day}
                  </p>
                </>
              );
              const cls = `pixel-box m-1 flex min-h-40 flex-col p-3 ${
                d.highlight ? "bg-navy" : "bg-panel"
              } transition-colors hover:bg-navy-dark`;
              return d.href ? (
                <Link key={d.day} href={d.href} className={cls}>
                  {inner}
                </Link>
              ) : (
                <div key={d.day} className={cls}>
                  {inner}
                </div>
              );
            })}
          </div>
        </Section>

        {/* How it works */}
        <Section id="how" title="HOW IT WORKS">
          <div className="grid gap-2 sm:grid-cols-2">
            {HOW_IT_WORKS.map((h) => (
              <div key={h.n} className="pixel-box m-1 bg-panel p-5">
                <PixelIcon name={h.sprite} className="h-9 w-9 text-beacon-bright" />
                <p className="font-pixel mt-5 text-xs leading-none text-bone sm:text-sm">
                  {h.n} {h.title}
                </p>
                <p className="mt-3 text-xs tracking-widest text-signal">{h.sub}</p>
                <p className="mt-2 text-sm leading-relaxed text-dust">{h.body}</p>
              </div>
            ))}
          </div>
        </Section>

        {/* Captains and the draft */}
        <Section id="draft" title="CAPTAINS + DRAFT">
          <ul className="pixel-box m-1 space-y-3 bg-panel p-5 text-sm leading-relaxed text-dust">
            {CAPTAINS_DRAFT.map((line) => (
              <li key={line} className="flex gap-3">
                <span className="text-signal-deep" aria-hidden>
                  ▸
                </span>
                {line}
              </li>
            ))}
          </ul>
        </Section>

        {/* A player short */}
        <Section id="short" title="SHORT A PLAYER?">
          <ul className="pixel-box m-1 mb-3 space-y-3 bg-panel p-5 text-sm leading-relaxed text-dust">
            {SHORT_TEAM.map((line) => (
              <li key={line} className="flex gap-3">
                <span className="text-signal-deep" aria-hidden>
                  ▸
                </span>
                {line}
              </li>
            ))}
          </ul>
          <div className="grid gap-2 md:grid-cols-3">
            {SHORT_HANDED.map((s) => (
              <div key={s.when} className="pixel-box m-1 bg-panel p-5">
                <p className="font-pixel text-[10px] leading-none text-signal sm:text-xs">{s.when}</p>
                <p className="mt-3 text-sm leading-relaxed text-dust">{s.body}</p>
              </div>
            ))}
          </div>
        </Section>

        {/* Blocks */}
        <Section id="blocks" title="THE BLOCKS">
          <div className="grid gap-2 md:grid-cols-3">
            {BLOCKS.map((b) => {
              const list = games.filter((g) => g.category === b.category);
              const many = list.length > 5;
              return (
                <div key={b.n} className="pixel-box m-1 flex flex-col bg-panel p-5">
                  <div className="flex items-start justify-between">
                    <span className="font-pixel text-base leading-none text-beacon-bright">{b.n}</span>
                    <PixelIcon name={b.sprite} className="h-8 w-8 text-beacon-bright" />
                  </div>
                  <p className="mt-5 text-lg font-semibold leading-tight text-bone">{b.title}</p>
                  <p className="text-xs tracking-widest text-dust">{b.when}</p>
                  <span className="font-pixel mt-4 self-start bg-beacon px-2 py-1.5 text-[9px] leading-none text-bone">
                    {b.format}
                  </span>
                  <p className="mt-4 text-sm leading-relaxed text-dust">{b.body}</p>
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {many ? (
                      <Chip>{list.length} DUEL GAMES</Chip>
                    ) : (
                      list.map((g) => <Chip key={g.id}>{g.name}</Chip>)
                    )}
                    {b.extraGames?.map((g) => <Chip key={g}>{g}</Chip>)}
                  </div>
                  <div className="mt-auto pt-6">
                    {b.points.map((p) => (
                      <p key={p.key} className="font-pixel text-[9px] leading-loose text-bone">
                        {p.label} {signed(pts(p.key))}
                      </p>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </Section>

        {/* Scoring */}
        <Section id="scoring" title="SCORING">
          <div className="grid grid-cols-2 gap-2">
            {HEADLINE_POINTS.map((h, i) => (
              <div key={h.label} className={`pixel-box m-1 p-5 ${i === 3 ? "bg-navy" : "bg-panel"}`}>
                <p className="font-pixel text-2xl leading-none text-bone sm:text-4xl">{signed(pts(h.key))}</p>
                <p className="mt-4 text-xs tracking-widest text-dust">{h.label}</p>
              </div>
            ))}
          </div>
          <p className="font-pixel mb-3 mt-8 text-[8px] leading-none text-beacon-bright">BONUSES</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {BONUSES.map((b) => (
              <div key={b.label} className="pixel-box m-1 flex items-center gap-4 bg-panel px-4 py-3">
                <span className="font-pixel w-8 text-xs leading-none text-gold">{signed(best(b.keys))}</span>
                <span className="text-sm font-semibold tracking-wide text-bone">{b.label}</span>
              </div>
            ))}
          </div>
          <div className="pixel-box m-1 mt-4 flex flex-wrap items-center gap-x-8 gap-y-2 bg-panel px-4 py-3">
            <span className="font-pixel text-[8px] leading-none text-beacon-bright">CONDUCT</span>
            {CONDUCT.map((c) => {
              const v = pts(c.key);
              return (
                <span key={c.key} className="text-sm tracking-wide text-bone">
                  {c.label}{" "}
                  <span className={v !== undefined && v < 0 ? "text-coral" : "text-signal"}>
                    {signed(v)}
                    {c.suffix}
                  </span>
                </span>
              );
            })}
          </div>
          <ul className="mt-4 space-y-2 text-sm leading-relaxed text-dust">
            {CONDUCT_NOTES.map((line) => (
              <li key={line} className="flex gap-3">
                <span className="text-coral" aria-hidden>
                  !
                </span>
                {line}
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs text-dust">
            <Link href="/leaderboard" className="text-signal hover:underline">
              FULL POINTS LIST &gt;
            </Link>
          </p>
        </Section>

        {/* Duel night */}
        <Section id="duels" title="DUEL NIGHT">
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            {DUEL_STEPS.map((s) => (
              <div key={s.title} className="pixel-box m-1 flex flex-col items-center bg-panel p-4 text-center">
                <PixelIcon name={s.sprite} className={`h-10 w-10 ${s.tone}`} />
                <p className="font-pixel mt-4 text-[10px] leading-none text-bone">{s.title}</p>
                <p className="mt-3 text-xs leading-relaxed text-dust">{s.body}</p>
              </div>
            ))}
          </div>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {DUEL_FACTS.stats.map((s) => (
              <div key={s.label} className="pixel-box m-1 bg-panel p-4">
                <p className="font-pixel text-xl leading-none text-bone">{s.value}</p>
                <p className="mt-3 text-xs tracking-widest text-dust">{s.label}</p>
              </div>
            ))}
            <div className="pixel-box m-1 bg-navy p-4">
              <p className="font-pixel text-xl leading-none text-bone">{signed(pts("duel_win"))}</p>
              <p className="mt-3 text-xs tracking-widest text-dust">PER WIN</p>
            </div>
          </div>
          <p className="mt-5 text-sm text-dust">{DUEL_FACTS.lineups}</p>
          <p className="font-pixel mb-3 mt-6 text-[8px] leading-none text-beacon-bright">
            THE POOL · {duelPool.length} GAMES
          </p>
          <div className="flex flex-wrap gap-1.5">
            {duelPool.map((g) => (
              <Chip key={g.id}>{g.name}</Chip>
            ))}
          </div>
          <div className="pixel-box m-1 mt-5 flex flex-wrap items-center justify-between gap-2 bg-navy px-4 py-3">
            <span className="font-pixel text-[10px] leading-none text-bone">{DUEL_FACTS.draw}</span>
            <span className="text-sm tracking-widest text-bone">{DUEL_FACTS.install}</span>
          </div>
        </Section>

        {/* Finals */}
        <Section id="finals" title="FINALS DAY">
          <p className="text-sm tracking-widest text-bone">{FINALS.when}</p>
          <p className="mt-2 text-sm font-semibold tracking-wide text-gold">{FINALS.notice}</p>
          <div className="mt-5 grid gap-2 sm:grid-cols-2">
            {FINALS.rounds.map((r, i) => (
              <div
                key={r.title}
                className={`pixel-box m-1 p-4 ${i === FINALS.rounds.length - 1 ? "bg-navy" : "bg-panel"}`}
              >
                <p className="font-pixel text-[9px] leading-none text-beacon-bright">{r.title}</p>
                <p className="mt-3 text-sm leading-relaxed text-bone">{r.body}</p>
              </div>
            ))}
          </div>
          <Panel className="mt-4" title="SEEDS">
            <p className="text-sm text-dust">{FINALS.seeds}</p>
          </Panel>
          <p className="mt-4 text-xs">
            <Link href="/bracket" className="text-signal hover:underline">
              SEE THE BRACKET &gt;
            </Link>
          </p>
        </Section>
      </div>
    </div>
  );
}
