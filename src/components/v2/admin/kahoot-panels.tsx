"use client";

// ============================================
// The Kahoot on the PRELIM tab: entering scores, and the captain ranking
// ============================================
// Two panels. KAHOOT is the list in a fixed order, so rows don't jump about
// while scores go in: each name's score, account and opt-out. CAPTAINS is
// everyone ranked by Kahoot plus Torch Run, with the top 6 marked.

import { useState } from "react";
import { FieldLabel, LoadingBlock, Notice, Panel, PixelButton, PixelInput, PixelSelect } from "@/components/v2/ui";
import { cn } from "@/lib/utils";
import { addKahootPlayer, linkKahoot, removeKahootPlayer, setKahootOptOut, setKahootScore } from "@/lib/vo/actions/kahoot";
import { CAPTAIN_SPOTS, rankCaptains, type RankedBest } from "@/lib/vo/prelim";
import type { Account } from "@/lib/vo/queries";
import type { VoKahoot } from "@/lib/vo/types";
import { useAction } from "@/lib/vo/use-action";

const GOLD = "text-[#F2C14E]";

/** Accounts whose name starts with this one come first: likely the same person. */
function byLikeness(name: string, accounts: Account[]): Account[] {
  const first = name.split(/[\s.]/)[0].toLowerCase();
  const like = (a: Account) => (a.display_name ?? "").toLowerCase().startsWith(first);
  return [...accounts].sort((a, b) => Number(like(b)) - Number(like(a)) || (a.display_name ?? "").localeCompare(b.display_name ?? ""));
}

export function KahootPanel({ entries, accounts, error }: { entries: VoKahoot[] | undefined; accounts: Account[]; error: unknown }) {
  const scored = entries?.filter((e) => e.score !== null).length ?? 0;
  const linked = entries?.filter((e) => e.user_id).length ?? 0;
  return (
    <Panel
      title={`KAHOOT (${entries?.length ?? 0})`}
      actions={
        entries && (
          <span className="font-pixel text-[10px] leading-none text-dust">
            {scored} SCORED · {linked} LINKED
          </span>
        )
      }
    >
      {error ? (
        <Notice>Couldn&apos;t load the Kahoot list. Has migrate_kahoot.sql been run?</Notice>
      ) : !entries ? (
        <LoadingBlock />
      ) : (
        <div className="flex flex-col gap-4">
          {entries.length > 0 && (
            <ul className="divide-y-2 divide-hairline">
              {entries.map((e) => (
                <KahootRow key={`${e.id}|${e.score}`} entry={e} accounts={accounts} taken={entries} />
              ))}
            </ul>
          )}
          <AddPlayer />
        </div>
      )}
    </Panel>
  );
}

function KahootRow({ entry, accounts, taken }: { entry: VoKahoot; accounts: Account[]; taken: VoKahoot[] }) {
  const action = useAction();
  const [score, setScore] = useState(entry.score === null ? "" : String(entry.score));
  const saved = entry.score === null ? "" : String(entry.score);
  const save = () => {
    const clean = score.trim();
    if (clean === saved) return;
    action.run(() => setKahootScore(entry.id, clean === "" ? null : Number(clean)));
  };
  const others = new Set(taken.filter((t) => t.id !== entry.id && t.user_id).map((t) => t.user_id));
  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <p className={cn("min-w-0 flex-1 basis-28 truncate text-sm", entry.opted_out ? "text-dust line-through" : "text-bone")}>{entry.name}</p>
        <PixelInput
          aria-label={`Kahoot score for ${entry.name}`}
          inputMode="numeric"
          placeholder="SCORE"
          className="w-28"
          value={score}
          onChange={(e) => setScore(e.target.value.replace(/[^\d]/g, ""))}
          onBlur={save}
          onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
        />
        <PixelSelect
          aria-label={`Account for ${entry.name}`}
          className="sm:w-48"
          value={entry.user_id ?? ""}
          disabled={action.pending}
          onChange={(e) => action.run(() => linkKahoot(entry.id, e.target.value || null))}
        >
          <option value="">NO ACCOUNT</option>
          {byLikeness(entry.name, accounts)
            .filter((a) => !others.has(a.id))
            .map((a) => (
              <option key={a.id} value={a.id}>
                {a.display_name ?? a.email}
              </option>
            ))}
        </PixelSelect>
        <PixelButton
          size="sm"
          variant="ghost"
          aria-pressed={entry.opted_out}
          className={entry.opted_out ? GOLD : undefined}
          loading={action.pending}
          onClick={() => action.run(() => setKahootOptOut(entry.id, !entry.opted_out))}
        >
          {entry.opted_out ? "OPTED OUT" : "OPT OUT"}
        </PixelButton>
        <PixelButton
          size="sm"
          variant="ghost"
          className="hover:text-[#F07050]"
          aria-label={`Remove ${entry.name}`}
          onClick={() => action.run((confirm) => removeKahootPlayer(entry.id, confirm))}
        >
          ✕
        </PixelButton>
      </div>
      {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}
    </li>
  );
}

function AddPlayer() {
  const action = useAction();
  const [name, setName] = useState("");
  const add = async () => {
    const r = await action.run(() => addKahootPlayer(name));
    if (r.ok) setName("");
  };
  return (
    <div className="flex flex-col gap-2">
      <FieldLabel htmlFor="kahoot-add">ADD A PLAYER</FieldLabel>
      <div className="flex gap-2">
        <PixelInput id="kahoot-add" placeholder="First name" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && name.trim() && add()} />
        <PixelButton size="sm" disabled={!name.trim()} loading={action.pending} onClick={add}>
          ADD
        </PixelButton>
      </div>
      {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}
    </div>
  );
}

export function CaptainRanking({ entries, best }: { entries: VoKahoot[] | undefined; best: RankedBest[] | undefined }) {
  if (!entries || !best) return null;
  const rows = rankCaptains(entries, best);
  const inRunning = rows.filter((r) => r.rank !== null).length;
  return (
    <Panel
      title="CAPTAINS: KAHOOT + TORCH RUN"
      actions={
        <span className={cn("font-pixel text-[10px] leading-none", inRunning >= CAPTAIN_SPOTS ? "text-dust" : GOLD)}>
          {inRunning} IN THE RUNNING
        </span>
      }
    >
      {rows.length === 0 ? (
        <p className="py-4 text-sm text-dust">Nobody on the Kahoot list yet.</p>
      ) : (
        <>
          {inRunning < CAPTAIN_SPOTS && (
            <Notice>
              Only {inRunning} in the running for {CAPTAIN_SPOTS} spots. You&apos;ll need to pick the rest.
            </Notice>
          )}
          <div className="font-pixel mt-2 grid grid-cols-[2rem_1fr_4.5rem_4.5rem_4.5rem] gap-x-3 pb-2 text-[8px] leading-none text-dust sm:grid-cols-[2.5rem_1fr_6rem_6rem_6rem]">
            <span>#</span>
            <span>NAME</span>
            <span className="text-right">KAHOOT</span>
            <span className="text-right">TORCH</span>
            <span className="text-right">TOTAL</span>
          </div>
          <ol>
            {rows.map((r, i) => {
              const top = r.rank !== null && i < CAPTAIN_SPOTS;
              return (
                <li key={r.id}>
                  <div
                    className={cn(
                      "grid grid-cols-[2rem_1fr_4.5rem_4.5rem_4.5rem] items-center gap-x-3 border-b-2 border-hairline py-2.5 text-sm sm:grid-cols-[2.5rem_1fr_6rem_6rem_6rem]",
                      r.rank === null && "opacity-50"
                    )}
                  >
                    <span className={cn("font-pixel text-xs leading-none", top ? GOLD : "text-dust")}>{r.rank ?? "–"}</span>
                    <span className="min-w-0 truncate text-bone">
                      {r.name}
                      {r.rank === null && <span className="font-pixel ml-2 text-[8px] text-dust">OPTED OUT</span>}
                      {r.rank !== null && !r.user_id && (
                        <span className="font-pixel ml-2 text-[8px] text-dust" title="Link their account on the KAHOOT list so their Torch Run counts">
                          NO ACCOUNT
                        </span>
                      )}
                    </span>
                    <span className="text-right text-dust">{r.score ?? "–"}</span>
                    <span className="text-right text-dust">{r.torch ?? "–"}</span>
                    <span className="font-pixel text-right text-xs leading-none text-bone">{r.total}</span>
                  </div>
                  {r.rank !== null && i === CAPTAIN_SPOTS - 1 && (
                    <p className={cn("font-pixel flex items-center gap-3 py-2 text-[9px] leading-none", GOLD)}>
                      <span className="h-0.5 flex-1 bg-[#F2C14E]" aria-hidden />
                      TOP {CAPTAIN_SPOTS}
                      <span className="h-0.5 flex-1 bg-[#F2C14E]" aria-hidden />
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
        </>
      )}
    </Panel>
  );
}
