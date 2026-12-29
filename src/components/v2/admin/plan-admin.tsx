"use client";

// ============================================
// The PLAN tab: admin duties, the duel tracker, and the to-do list
// ============================================
// DUTIES says which admin is on logistics and which on broadcast + points.
// DUEL TRACKER lists every duel game once the games are picked: who plays it
// for each side, a button to call the winner, and who called it. A call saves
// the match result itself, so the points follow once a pairing's five games
// are in. TO-DO is the admins' checklist for the week.

import { useState } from "react";
import Link from "next/link";
import { useAppStore } from "@/lib/store";
import { useLive } from "@/lib/vo/live";
import { PLAN, fetchAccounts, type Account } from "@/lib/vo/queries";
import { useAction } from "@/lib/vo/use-action";
import { addPlanTask, removePlanTask, setDutyHolder, setPlanTaskDone, updatePlanTask } from "@/lib/vo/actions/plan";
import { declareDuelWinner } from "@/lib/vo/actions/matches";
import { DUTY_INFO, DUTY_LABEL } from "@/lib/vo/plan";
import { readResult, seriesState } from "@/lib/vo/results";
import type { AdminDuty, VoAdminDuty, VoPlanTask } from "@/lib/vo/types";
import { useDuels } from "@/components/v2/duels/use-duels";
import type { DuelView } from "@/components/v2/duels/duel-view";
import { FieldLabel, LoadingBlock, Notice, Panel, PixelButton, PixelInput, PixelSelect, TeamSwatch } from "@/components/v2/ui";
import { cn } from "@/lib/utils";

const DUTIES: AdminDuty[] = ["logistics", "broadcast"];
const TIME = new Intl.DateTimeFormat(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" });

export function PlanAdmin() {
  const { data, error } = useLive(PLAN.key, PLAN.tables, PLAN.fetch);
  const { data: accounts = [] } = useLive("accounts", ["vo_teams"], fetchAccounts);
  const admins = accounts.filter((a) => a.role === "admin");

  const plan = error ? (
    <Notice tone="warn">Couldn&apos;t load the duties and to-do list. Has migrate_plan.sql been run?</Notice>
  ) : !data ? (
    <LoadingBlock />
  ) : null;
  return (
    <div className="flex flex-col gap-8">
      {plan ?? <DutiesPanel duties={data!.duties} admins={admins} />}
      <DuelTracker />
      {!plan && <TodoPanel tasks={data!.tasks} duties={data!.duties} />}
    </div>
  );
}

// ---- Duties ----

function DutiesPanel({ duties, admins }: { duties: VoAdminDuty[]; admins: Account[] }) {
  return (
    <Panel
      title="ADMIN DUTIES"
      actions={
        <Link href="/admin/schedule" className="font-pixel text-[10px] leading-none text-signal hover:underline">
          SCHEDULE &gt;
        </Link>
      }
    >
      <div className="grid gap-4 md:grid-cols-2">
        {DUTIES.map((duty) => (
          <DutyCard key={duty} duty={duty} holder={duties.find((d) => d.duty === duty)?.user_id ?? null} admins={admins} />
        ))}
      </div>
    </Panel>
  );
}

function DutyCard({ duty, holder, admins }: { duty: AdminDuty; holder: string | null; admins: Account[] }) {
  const action = useAction();
  const info = DUTY_INFO[duty];
  return (
    <div className="flex flex-col gap-3 bg-void p-4 ring-2 ring-inset ring-hairline">
      <p className="font-pixel text-[10px] leading-none text-signal">{info.title}</p>
      <PixelSelect
        aria-label={`Admin on ${info.title.toLowerCase()}`}
        value={holder ?? ""}
        disabled={action.pending}
        onChange={(e) => {
          const next = e.target.value || null;
          action.run(() => setDutyHolder(duty, next));
        }}
      >
        <option value="">NOBODY YET</option>
        {admins.map((a) => (
          <option key={a.id} value={a.id}>
            {a.display_name ?? a.email}
          </option>
        ))}
      </PixelSelect>
      <ul className="list-disc space-y-1 pl-4 text-xs leading-relaxed text-dust">
        {info.jobs.map((j) => (
          <li key={j}>{j}</li>
        ))}
      </ul>
      {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}
    </div>
  );
}

// ---- Duel tracker ----

function DuelTracker() {
  const { views, isLoading } = useDuels();
  const duels = views.filter((v) => v.match.block === "duel" && v.match.status !== "cancelled");
  return (
    <Panel title={`DUEL TRACKER (${duels.length})`}>
      {isLoading ? (
        <LoadingBlock />
      ) : duels.length === 0 ? (
        <p className="text-xs text-dust">No duels yet. They show up here after Wednesday&apos;s draw.</p>
      ) : (
        <div className="flex flex-col gap-6">
          {duels.map((v) => (
            <DuelPairing key={v.match.id} view={v} />
          ))}
        </div>
      )}
    </Panel>
  );
}

function DuelPairing({ view }: { view: DuelView }) {
  const [a, b] = view.sides;
  const result = readResult(view.match.result);
  const winners = result.games ?? [];
  const state = a && b ? seriesState("duel", winners, a.id, b.id) : null;
  const wins = (id?: string) => winners.filter((w) => w && w === id).length;
  return (
    <section className="bg-void ring-2 ring-inset ring-hairline">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-hairline px-4 py-3">
        <p className="flex flex-wrap items-center gap-2 text-sm text-bone">
          <TeamSwatch color={a?.color ?? "#1D1710"} />
          {a?.name ?? "TBD"}
          <span className="font-pixel text-[10px] text-signal">
            {wins(a?.id)} – {wins(b?.id)}
          </span>
          {b?.name ?? "TBD"}
          <TeamSwatch color={b?.color ?? "#1D1710"} />
        </p>
        <span className={cn("font-pixel text-[9px] leading-none", state?.decided ? "text-signal" : "text-dust")}>
          {state?.decided
            ? `${(state.winner === a?.id ? a?.name : b?.name)?.toUpperCase()} WIN · POINTS IN`
            : `${winners.filter(Boolean).length}/5 CALLED`}
        </span>
      </header>
      {!view.draftDone || view.games.length === 0 ? (
        <p className="px-4 py-3 text-xs text-dust">The games aren&apos;t picked yet.</p>
      ) : (
        <ul className="divide-y-2 divide-hairline">
          {view.games.map((g) => (
            <DuelGameRow key={g.id} view={view} game={g} />
          ))}
        </ul>
      )}
    </section>
  );
}

function DuelGameRow({ view, game }: { view: DuelView; game: DuelView["games"][number] }) {
  const action = useAction();
  const index = game.game - 1;
  const result = readResult(view.match.result);
  const winner = result.games?.[index] ?? null;
  const call = result.calls?.[index] ?? null;
  const player = (side: 0 | 1) => {
    const team = view.sides[side];
    const id = view.lineup(team?.id)?.assignments?.[game.id];
    return id ? (team?.players.find((p) => p.id === id)?.name ?? "?") : null;
  };
  const call_ = (teamId: string | null) => action.run((c) => declareDuelWinner(view.match.id, index, teamId, c));

  return (
    <li className="px-4 py-3">
      <div className="grid items-center gap-3 sm:grid-cols-[9rem_1fr_auto_1fr]">
        <p className="font-pixel text-[9px] leading-relaxed text-dust">
          GAME {game.game}
          <span className="block text-bone">{game.name.toUpperCase()}</span>
        </p>
        {([0, 1] as const).map((side) => {
          const team = view.sides[side];
          const name = player(side);
          const won = !!team && winner === team.id;
          const button = (
            <PixelButton
              key={side}
              size="sm"
              variant={won ? undefined : "ghost"}
              disabled={!team}
              loading={action.pending}
              aria-pressed={won}
              className={cn("w-full justify-between gap-2", side === 1 && "sm:order-4")}
              onClick={() => call_(won ? null : (team?.id ?? null))}
              title={won ? "Press again to clear" : "Call this player the winner"}
            >
              <span className="flex min-w-0 items-center gap-2">
                <TeamSwatch color={team?.color ?? "#1D1710"} />
                <span className="truncate normal-case">{name ?? "Lineup not in"}</span>
              </span>
              <span>{won ? "WON" : "WIN"}</span>
            </PixelButton>
          );
          return side === 0 ? (
            button
          ) : (
            <span key="vs-and-b" className="contents">
              <span className="font-pixel hidden text-center text-[9px] text-dust sm:order-3 sm:block">VS</span>
              {button}
            </span>
          );
        })}
      </div>
      <p className="mt-2 text-[11px] text-dust">
        {winner && call ? (
          <>
            Called by <span className="text-bone">{call.name || "an admin"}</span>, {TIME.format(new Date(call.at))}
          </>
        ) : winner ? (
          "Called before tracking started"
        ) : (
          "Not called yet"
        )}
      </p>
      {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}
    </li>
  );
}

// ---- To-do ----

type Filter = "all" | "mine" | "open";

function TodoPanel({ tasks, duties }: { tasks: VoPlanTask[]; duties: VoAdminDuty[] }) {
  const me = useAppStore((s) => s.user?.id);
  const myDuties = duties.filter((d) => d.user_id && d.user_id === me).map((d) => d.duty);
  const [filter, setFilter] = useState<Filter>("all");
  const shown = tasks.filter((t) =>
    filter === "open" ? !t.done : filter === "mine" ? t.duty === "both" || (t.duty !== null && myDuties.includes(t.duty as AdminDuty)) : true
  );
  const done = tasks.filter((t) => t.done).length;

  return (
    <Panel
      title={`TO-DO (${done}/${tasks.length} DONE)`}
      actions={
        <div className="flex gap-1">
          {(["all", "mine", "open"] as Filter[]).map((f) => (
            <PixelButton key={f} size="sm" variant={filter === f ? undefined : "ghost"} onClick={() => setFilter(f)}>
              {f === "all" ? "ALL" : f === "mine" ? "MINE" : "NOT DONE"}
            </PixelButton>
          ))}
        </div>
      }
    >
      <AddTask />
      {filter === "mine" && myDuties.length === 0 && (
        <Notice tone="info">You don&apos;t hold a duty yet. Pick yourself under ADMIN DUTIES.</Notice>
      )}
      <ul className="divide-y-2 divide-hairline">
        {shown.map((t) => (
          <TaskRow key={`${t.id}|${t.title}|${t.due}`} task={t} />
        ))}
      </ul>
    </Panel>
  );
}

function TaskRow({ task }: { task: VoPlanTask }) {
  const action = useAction();
  const [title, setTitle] = useState(task.title);
  const [due, setDue] = useState(task.due ?? "");
  const saveTitle = () => {
    if (title.trim() && title.trim() !== task.title) action.run(() => updatePlanTask(task.id, { title }));
  };
  const saveDue = () => {
    if (due.trim().toUpperCase() !== (task.due ?? "")) action.run(() => updatePlanTask(task.id, { due }));
  };
  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <input
          type="checkbox"
          className="h-4 w-4 accent-[#16BA9F]"
          aria-label={`Done: ${task.title}`}
          checked={task.done}
          disabled={action.pending}
          onChange={(e) => {
            const done = e.target.checked;
            action.run(() => setPlanTaskDone(task.id, done));
          }}
        />
        <PixelInput
          aria-label="Task"
          className={cn("min-w-0 flex-1 basis-56", task.done && "text-dust line-through")}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={saveTitle}
          onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
        />
        <PixelInput
          aria-label={`Day for ${task.title}`}
          placeholder="DAY"
          className="w-36 uppercase"
          value={due}
          onChange={(e) => setDue(e.target.value)}
          onBlur={saveDue}
          onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
        />
        <PixelSelect
          aria-label={`Duty for ${task.title}`}
          className="w-36"
          value={task.duty ?? ""}
          disabled={action.pending}
          onChange={(e) => {
            const duty = (e.target.value || null) as VoPlanTask["duty"];
            action.run(() => updatePlanTask(task.id, { duty }));
          }}
        >
          <option value="">ANYONE</option>
          <option value="logistics">{DUTY_LABEL.logistics}</option>
          <option value="broadcast">{DUTY_LABEL.broadcast}</option>
          <option value="both">{DUTY_LABEL.both}</option>
        </PixelSelect>
        <PixelButton
          size="sm"
          variant="ghost"
          className="hover:text-[#F07050]"
          aria-label={`Remove ${task.title}`}
          onClick={() => action.run(() => removePlanTask(task.id))}
        >
          ✕
        </PixelButton>
      </div>
      {task.done && task.done_at && (
        <p className="mt-1 pl-7 text-[11px] text-dust">
          Done by <span className="text-bone">{task.done_by_name ?? "an admin"}</span>, {TIME.format(new Date(task.done_at))}
        </p>
      )}
      {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}
    </li>
  );
}

function AddTask() {
  const action = useAction();
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const [duty, setDuty] = useState<VoPlanTask["duty"]>(null);
  const add = async () => {
    const r = await action.run(() => addPlanTask({ title, due, duty }));
    if (r.ok) {
      setTitle("");
      setDue("");
    }
  };
  return (
    <div className="mb-4 flex flex-col gap-2 border-b-2 border-hairline pb-4">
      <FieldLabel htmlFor="plan-add">ADD A TASK</FieldLabel>
      <div className="flex flex-wrap gap-2">
        <PixelInput
          id="plan-add"
          className="min-w-0 flex-1 basis-56"
          placeholder="What needs doing"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && title.trim() && add()}
        />
        <PixelInput aria-label="Day" placeholder="DAY" className="w-36 uppercase" value={due} onChange={(e) => setDue(e.target.value)} />
        <PixelSelect
          aria-label="Duty"
          className="w-36"
          value={duty ?? ""}
          onChange={(e) => setDuty((e.target.value || null) as VoPlanTask["duty"])}
        >
          <option value="">ANYONE</option>
          <option value="logistics">{DUTY_LABEL.logistics}</option>
          <option value="broadcast">{DUTY_LABEL.broadcast}</option>
          <option value="both">{DUTY_LABEL.both}</option>
        </PixelSelect>
        <PixelButton size="sm" disabled={!title.trim()} loading={action.pending} onClick={add}>
          ADD
        </PixelButton>
      </div>
      {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}
    </div>
  );
}
