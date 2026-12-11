"use client";

// ============================================
// BracketView — Finals Day, drawn from the stored results
// ============================================
// The same view for everyone; admins get the result entry in place (tap a
// team to make it the winner, type times and scores). Everything after a
// result is recomputed from it, so the bracket fills itself in.

import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { RUNS, computeBracket, readInputs, type Bracket, type HeadToHead, type HeadToHeadId } from "@/lib/vo/bracket";
import type { BracketData } from "@/lib/vo/queries";
import { setGrandScores, setMatchWinner, setRunTimes } from "@/lib/vo/actions/bracket";
import { useAction } from "@/lib/vo/use-action";
import { Notice, PixelButton, PixelInput, TeamSwatch } from "@/components/v2/ui";
import { PixelIcon } from "@/components/v2/pixel-icons";
import { cn } from "@/lib/utils";

interface Ctx {
  data: BracketData;
  seeds: string[];
  admin: boolean;
}

const team = (ctx: Ctx, id: string | null) => (id ? ctx.data.teams.find((t) => t.id === id) : undefined);
const seedOf = (ctx: Ctx, id: string | null) => (id ? ctx.seeds.indexOf(id) + 1 || null : null);
const gameName = (ctx: Ctx, id: string, fallback: string) => ctx.data.games.find((g) => g.id === id)?.name ?? fallback;
/** The first three finals games are a surprise: only admins see them. */
const secretGame = (ctx: Ctx, id: string, fallback: string) => (ctx.admin ? gameName(ctx, id, fallback) : "???");

// The tree is drawn on a fixed canvas (it scrolls sideways on a phone), so
// the connector lines can be placed exactly. Sizes in px.
const COL = 220; // a column's width
const GAP = 56; // the gap between columns, where the lines run
const ROW = 34; // one team row
const x = (col: number) => col * (COL + GAP);

// Upper bracket: two boxes per column, stacked.
const U = 44; // top of the first upper box
const U_STEP = 2 * ROW + 32; // from one upper box to the next
// Lower bracket: the three runs, centred on one line.
const L_LABEL = U + U_STEP + 2 * ROW + 40;
const L_MID = L_LABEL + 44 + 2 * ROW; // the runs' centre line (run 1 has 4 rows)
const JOIN = U + ROW + U_STEP / 2; // where the two Winners Round lines meet
// The Grand Final sits halfway between the upper and lower lines, which
// join in the gap before it.
const G_MID = (JOIN + L_MID) / 2;
const G_TOP = G_MID - 1.5 * ROW;
const G_JOIN_X = x(3) - GAP / 2;
const WIDTH = x(3) + COL;
const HEIGHT = L_MID + 2 * ROW + 8;

export function BracketView({ data, admin = false }: { data: BracketData; admin?: boolean }) {
  const inputs = readInputs(data.nodes);
  if (!inputs.seeds)
    return (
      <div
        role="status"
        className="pixel-box m-1 flex flex-col items-center gap-5 bg-panel px-6 py-16 text-center sm:py-20"
      >
        <PixelIcon name="crown" className="h-12 w-12 text-dust/60 sm:h-16 sm:w-16" />
        <p className="font-pixel text-xs leading-relaxed text-bone sm:text-base">NOT SEEDED YET</p>
        <p className="text-sm tracking-widest text-dust sm:text-base">No seeds yet. Check back after Friday.</p>
      </div>
    );
  const b = computeBracket(inputs);
  const ctx: Ctx = { data, seeds: inputs.seeds, admin };
  const problems = [...b.losers.runs.map((r, i) => (r.problem ? `Run ${i + 1}: ${r.problem}` : null)), b.grand.problem].filter(Boolean);

  return (
    <div className="flex flex-col gap-12 sm:gap-16">
      {b.podium && <Podium ctx={ctx} podium={b.podium} />}

      <div className="space-y-4">
        {problems.map((p) => (
          <Notice key={p} tone="warn">{p}</Notice>
        ))}
        <div className="overflow-x-auto pb-2">
          <div className="relative" style={{ width: WIDTH, height: HEIGHT }}>
            {/* Section and round labels. */}
            <Label left={0} top={0} section="UPPER BRACKET" round={`OPENING · ${secretGame(ctx, "group-krillion", "Group Krillion")}`} />
            <Label left={x(1)} top={0} round={`WINNERS ROUND · ${secretGame(ctx, "smash-kart", "Smash & Kart")}`} />
            <Label left={x(3)} top={G_TOP - 38} round={`GRAND FINAL · ${gameName(ctx, "jeopardy", "Jeopardy")}`} />
            <Label left={0} top={L_LABEL} section="LOWER BRACKET" round={`RUN 1 · ${secretGame(ctx, "pico-park", "Pico Park")}`} />
            <Label left={x(1)} top={L_LABEL} round="RUN 2" />
            <Label left={x(2)} top={L_LABEL} round="RUN 3" />

            {/* Upper: the 4-5 winner meets seed 1, the 3-6 winner seed 2,
                each on its box's second row, so the lines run straight. */}
            <Match ctx={ctx} h={b.h2h["opening-2"]} left={0} top={U} />
            <Match ctx={ctx} h={b.h2h["opening-1"]} left={0} top={U + U_STEP} />
            <Match ctx={ctx} h={b.h2h["winners-1"]} left={x(1)} top={U} />
            <Match ctx={ctx} h={b.h2h["winners-2"]} left={x(1)} top={U + U_STEP} />
            <Line x1={COL} x2={x(1)} y={U + ROW * 1.5} lit={!!b.h2h["opening-2"].winner} />
            <Line x1={COL} x2={x(1)} y={U + U_STEP + ROW * 1.5} lit={!!b.h2h["opening-1"].winner} />
            {/* Both Winners Round winners into the Grand Final. */}
            <Line x1={x(1) + COL} x2={x(1) + COL + GAP / 2} y={U + ROW} lit={!!b.h2h["winners-1"].winner} />
            <Line x1={x(1) + COL} x2={x(1) + COL + GAP / 2} y={U + U_STEP + ROW} lit={!!b.h2h["winners-2"].winner} />
            <VLine x={x(1) + COL + GAP / 2} y1={U + ROW} y2={U + U_STEP + ROW} lit={!!b.h2h["winners-1"].winner && !!b.h2h["winners-2"].winner} />
            <Line x1={x(1) + COL + GAP / 2} x2={G_JOIN_X} y={JOIN} lit={!!b.h2h["winners-1"].winner && !!b.h2h["winners-2"].winner} />
            <VLine x={G_JOIN_X} y1={JOIN} y2={L_MID} lit={!!b.grand.winner} />
            <Line x1={G_JOIN_X} x2={x(3)} y={G_MID} lit={!!b.grand.winner} />

            {/* Lower: three runs, the slowest out each time. */}
            {Array.from({ length: RUNS }, (_, r) => (
              <Run key={r} ctx={ctx} b={b} run={r} left={x(r)} mid={L_MID} />
            ))}
            {Array.from({ length: RUNS }, (_, r) => (
              <Line key={r} x1={x(r) + COL} x2={r === RUNS - 1 ? G_JOIN_X : x(r + 1)} y={L_MID} lit={!!b.losers.runs[r]?.out} />
            ))}

            <Grand ctx={ctx} b={b} left={x(3)} top={G_TOP} />
          </div>
        </div>
      </div>

      {admin && (
        <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
          {b.losers.runs.map((r, i) => (
            <div key={i} className="pixel-box m-1 bg-panel p-3">
              <RunEntry key={`${i}:${r.teams.join(",")}:${JSON.stringify(r.times)}`} ctx={ctx} run={i} teams={r.teams} times={r.times} />
            </div>
          ))}
          {b.grand.teams.every(Boolean) && (
            <div className="pixel-box m-1 bg-panel p-3">
              <ScoreEntry key={JSON.stringify(b.grand.scores)} ctx={ctx} teams={b.grand.teams as string[]} scores={b.grand.scores} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Label({ left, top, section, round }: { left: number; top: number; section?: string; round: string }) {
  return (
    <div className="absolute" style={{ left, top, width: COL }}>
      {section && <p className="font-pixel mb-1.5 text-[8px] leading-none text-signal">{section}</p>}
      <p className="truncate text-[11px] tracking-wide text-dust uppercase" style={{ marginTop: section ? 0 : 14 }}>
        {round}
      </p>
    </div>
  );
}

const LINE = "#3A3226";
const LIT = "#16BA9F";

function Line({ x1, x2, y, lit }: { x1: number; x2: number; y: number; lit?: boolean }) {
  return <div aria-hidden className="absolute h-0.5" style={{ left: x1, top: y - 1, width: x2 - x1, background: lit ? LIT : LINE }} />;
}

function VLine({ x: left, y1, y2, lit }: { x: number; y1: number; y2: number; lit?: boolean }) {
  return <div aria-hidden className="absolute w-0.5" style={{ left: left - 1, top: y1, height: y2 - y1, background: lit ? LIT : LINE }} />;
}

/** One team's line in a box: name on the left, its result in a cell on the right. */
function TeamRow({
  ctx,
  id,
  result,
  state,
  onClick,
  disabled,
  divider,
}: {
  ctx: Ctx;
  id: string | null;
  result?: React.ReactNode;
  state: "win" | "lose" | "out" | "open";
  onClick?: () => void;
  disabled?: boolean;
  divider?: boolean;
}) {
  const inner = (
    <>
      <TeamName
        ctx={ctx}
        id={id}
        className={cn(
          "min-w-0 flex-1 px-3 text-[13px]",
          state === "win" ? "font-bold text-bone" : state === "open" ? "text-bone" : "text-dust",
          state === "out" && "line-through"
        )}
      />
      <span
        className={cn(
          "flex h-full w-14 shrink-0 items-center justify-center text-[12px] tabular-nums",
          state === "win" ? "bg-signal font-bold text-void" : "bg-hairline text-dust"
        )}
      >
        {result}
      </span>
    </>
  );
  const cls = cn("flex w-full items-center text-left", divider && "border-t-2 border-hairline");
  const style = { height: ROW };
  return onClick ? (
    <button className={cn(cls, "hover:bg-void disabled:opacity-60")} style={style} onClick={onClick} disabled={disabled} aria-pressed={state === "win"}>
      {inner}
    </button>
  ) : (
    <div className={cls} style={style}>
      {inner}
    </div>
  );
}

function Box({ left, top, height, children, accent }: { left: number; top: number; height?: number; children: React.ReactNode; accent?: string }) {
  return (
    <div
      className="absolute overflow-hidden bg-panel ring-2 ring-hairline ring-inset"
      style={{ left, top, width: COL, height, boxShadow: accent ? `inset 3px 0 0 ${accent}` : undefined }}
    >
      {children}
    </div>
  );
}

function Match({ ctx, h, left, top }: { ctx: Ctx; h: HeadToHead; left: number; top: number }) {
  const action = useAction();
  const ready = !!h.teams[0] && !!h.teams[1];
  return (
    <>
      <Box left={left} top={top}>
        {h.teams.map((id, i) => {
          const state = !id || !h.winner ? "open" : h.winner === id ? "win" : "lose";
          return (
            <TeamRow
              key={i}
              ctx={ctx}
              id={id}
              divider={i === 1}
              state={state}
              result={state === "win" ? "W" : state === "lose" ? "L" : ""}
              disabled={action.pending}
              onClick={ctx.admin && ready && id ? () => action.run((c) => setMatchWinner(h.id as HeadToHeadId, h.winner === id ? null : id, c)) : undefined}
            />
          );
        })}
      </Box>
      {action.error && (
        <div className="absolute z-10" style={{ left, top: top + 2 * ROW + 4, width: COL }}>
          <Notice onDismiss={action.clearError}>{action.error}</Notice>
        </div>
      )}
    </>
  );
}

function Run({ ctx, b, run, left, mid }: { ctx: Ctx; b: Bracket; run: number; left: number; mid: number }) {
  const r = b.losers.runs[run];
  // Before a run is reached, it shows the places still to be filled.
  const size = 4 - run;
  const teams: (string | null)[] = r ? r.teams : run === 0 ? b.losers.teams : Array.from({ length: size }, () => null);
  const last = run === RUNS - 1;
  return (
    <Box left={left} top={mid - (teams.length * ROW) / 2}>
      {teams.map((id, i) => {
        const time = id && r ? r.times[id] : null;
        const out = !!id && r?.out === id;
        const through = last && !!r?.out && !!id && !out;
        return (
          <TeamRow
            key={id ?? i}
            ctx={ctx}
            id={id}
            divider={i > 0}
            state={out ? "out" : through ? "win" : "open"}
            result={out ? <span className="font-pixel text-[8px] text-[#E4572E]">OUT</span> : time != null ? `${time}s` : ""}
          />
        );
      })}
    </Box>
  );
}

function Grand({ ctx, b, left, top }: { ctx: Ctx; b: Bracket; left: number; top: number }) {
  const g = b.grand;
  return (
    <Box left={left} top={top} accent="#F5A623">
      <div>
        {g.teams.map((id, i) => {
          const score = id ? g.scores[id] : null;
          return (
            <TeamRow
              key={id ?? i}
              ctx={ctx}
              id={id}
              divider={i > 0}
              state={!id || !g.winner ? "open" : g.winner === id ? "win" : "lose"}
              result={score != null ? score : ""}
            />
          );
        })}
      </div>
    </Box>
  );
}

function TeamName({ ctx, id, className }: { ctx: Ctx; id: string | null; className?: string }) {
  const t = team(ctx, id);
  const s = seedOf(ctx, id);
  return (
    <span className={cn("flex min-w-0 items-center gap-2", className)}>
      <TeamSwatch color={t?.color ?? "#1D1710"} />
      {s && <span className="font-pixel text-[8px] text-dust">{s}</span>}
      <span className="truncate">{t?.name ?? "TBD"}</span>
    </span>
  );
}

function RunEntry({ ctx, run, teams, times }: { ctx: Ctx; run: number; teams: string[]; times: Record<string, number | null> }) {
  const [vals, setVals] = useState<Record<string, string>>(() =>
    Object.fromEntries(teams.map((t) => [t, times[t] != null ? String(times[t]) : ""]))
  );
  const action = useAction();
  const parsed = Object.fromEntries(teams.map((t) => [t, vals[t].trim() === "" ? null : Number(vals[t])]));
  const bad = Object.values(parsed).some((v) => v !== null && (!Number.isFinite(v) || v < 0));

  return (
    <div className="space-y-2 border-t-4 border-hairline pt-3">
      <p className="font-pixel text-[8px] text-dust">RUN {run + 1} TIMES (SECONDS)</p>
      {teams.map((t) => (
        <label key={t} className="flex items-center gap-2 text-sm text-bone">
          <TeamName ctx={ctx} id={t} className="flex-1" />
          <PixelInput className="w-24 text-right" inputMode="decimal" value={vals[t]} onChange={(e) => setVals((v) => ({ ...v, [t]: e.target.value }))} />
        </label>
      ))}
      {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}
      <PixelButton size="sm" disabled={bad} loading={action.pending} onClick={() => action.run((c) => setRunTimes(run, parsed, c))}>
        SAVE RUN {run + 1}
      </PixelButton>
    </div>
  );
}

function ScoreEntry({ ctx, teams, scores }: { ctx: Ctx; teams: string[]; scores: Record<string, number | null> }) {
  const [vals, setVals] = useState<Record<string, string>>(() =>
    Object.fromEntries(teams.map((t) => [t, scores[t] != null ? String(scores[t]) : ""]))
  );
  const action = useAction();
  const parsed = Object.fromEntries(teams.map((t) => [t, vals[t].trim() === "" ? null : Number(vals[t])]));
  const bad = Object.values(parsed).some((v) => v !== null && !Number.isFinite(v));

  return (
    <div className="space-y-2 border-t-4 border-hairline pt-3">
      <p className="font-pixel text-[8px] text-dust">SCORES</p>
      {teams.map((t) => (
        <label key={t} className="flex items-center gap-2 text-sm text-bone">
          <TeamName ctx={ctx} id={t} className="flex-1" />
          <PixelInput className="w-28 text-right" inputMode="numeric" value={vals[t]} onChange={(e) => setVals((v) => ({ ...v, [t]: e.target.value }))} />
        </label>
      ))}
      {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}
      <PixelButton size="sm" disabled={bad} loading={action.pending} onClick={() => action.run((c) => setGrandScores(parsed, c))}>
        SAVE SCORES
      </PixelButton>
    </div>
  );
}

const PLACE = {
  1: { label: "1ST", color: "#F5A623", height: "h-40 sm:h-48" },
  2: { label: "2ND", color: "#C0C0C0", height: "h-28 sm:h-36" },
  3: { label: "3RD", color: "#CD7F32", height: "h-20 sm:h-24" },
} as const;

/**
 * The champions' podium: second on the left, first in the middle, third on
 * the right, each crowned. The steps rise third, then second, then first.
 */
function Podium({ ctx, podium }: { ctx: Ctx; podium: NonNullable<Bracket["podium"]> }) {
  const reduceMotion = useReducedMotion();
  // Finishing order 1, 2, 3 stands as middle, left, right.
  const stands = [podium[1], podium[0], podium[2]].filter(Boolean);
  const rise = (finish: number) => (reduceMotion ? 0 : [0.9, 0.5, 0.1][finish]);

  return (
    <section className="pixel-box m-1 bg-panel px-4 pt-6">
      <p className="font-pixel text-center text-[9px] leading-none text-dust">VIRTUALYMPICS CHAMPIONS</p>
      <div className="mt-6 grid grid-cols-3 items-end gap-2 sm:gap-4">
        {stands.map((p) => {
          const finish = podium.indexOf(p);
          const look = PLACE[Math.min(p.place, 3) as 1 | 2 | 3];
          const t = team(ctx, p.teamId);
          const first = p.place === 1;
          return (
            <div key={p.teamId} className="flex min-w-0 flex-col items-center">
              <motion.div
                initial={reduceMotion ? false : { opacity: 0, y: -24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: rise(finish) + 0.5, type: "spring", stiffness: 260, damping: 14 }}
                className="flex min-w-0 flex-col items-center text-center"
              >
                <PixelIcon name="crown" className={first ? "h-10 w-10 sm:h-14 sm:w-14" : "h-7 w-7 sm:h-9 sm:w-9"} style={{ color: look.color }} />
                <p
                  className={cn("mt-2 max-w-full truncate text-bone", first ? "text-base sm:text-2xl" : "text-sm sm:text-lg")}
                  style={first ? { textShadow: `0 0 20px ${t?.color ?? look.color}` } : undefined}
                >
                  {t?.name ?? "?"}
                </p>
                <p className="mt-1 text-xs text-dust tabular-nums">{p.score}</p>
              </motion.div>
              <motion.div
                initial={reduceMotion ? false : { scaleY: 0 }}
                animate={{ scaleY: 1 }}
                transition={{ delay: rise(finish), duration: 0.45, ease: "easeOut" }}
                className={cn("mt-3 flex w-full origin-bottom items-start justify-center pt-3", look.height)}
                style={{ backgroundColor: t?.color ?? "#1D1710", boxShadow: `inset 0 6px 0 ${look.color}` }}
              >
                <span className="font-pixel text-sm text-void sm:text-lg">{look.label}</span>
              </motion.div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
