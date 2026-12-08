"use client";

import { useMemo, useState } from "react";
import { addPoints } from "@/lib/vo/actions/points";
import { useLive } from "@/lib/vo/live";
import { LEDGER } from "@/lib/vo/queries";
import { MAX_QUANTITY, resolvePointsInput, signed, type PointsInput } from "@/lib/vo/points";
import { useAction } from "@/lib/vo/use-action";
import { POINTS_BLOCKS, type PointsBlock } from "@/lib/vo/types";
import { FieldLabel, LoadingBlock, Notice, Panel, PixelButton, PixelInput, PixelSelect, TeamSwatch } from "@/components/v2/ui";
import { cn } from "@/lib/utils";

const CUSTOM = "__custom";

/**
 * Pick the teams, pick what they earned, press ADD. Choosing an earner fills in
 * the points and the block from the config, so the number can't be mistyped;
 * "Custom" is for anything the config doesn't cover, and needs a note.
 */
export function AddPointsForm() {
  const { data, isLoading } = useLive(LEDGER.key, LEDGER.tables, LEDGER.fetch);
  const action = useAction();

  const [teamIds, setTeamIds] = useState<string[]>([]);
  const [earnerKey, setEarnerKey] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [amount, setAmount] = useState("");
  const [block, setBlock] = useState<PointsBlock | "">("");
  const [note, setNote] = useState("");
  const [done, setDone] = useState<string | null>(null);

  const earners = useMemo(() => (data?.earners ?? []).filter((e) => e.active), [data]);
  const custom = earnerKey === CUSTOM;

  const input: PointsInput = custom
    ? { amount: Number(amount), block: block || undefined, note }
    : { earnerKey: earnerKey || null, quantity: Number(quantity), note };
  const preview = earnerKey ? resolvePointsInput(input, earners) : null;

  if (isLoading || !data) return <LoadingBlock />;

  const toggleTeam = (id: string) =>
    setTeamIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  const allOn = teamIds.length === data.teams.length;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setDone(null);
    const res = await action.run(() => addPoints(teamIds, input));
    if (res.ok && preview?.ok) {
      const names = data.teams.filter((t) => teamIds.includes(t.id)).map((t) => t.name);
      setDone(`Added ${signed(preview.values.amount)} to ${names.join(", ")}.`);
      setTeamIds([]);
      setQuantity("1");
      setNote("");
      setAmount("");
    }
  };

  return (
    <Panel title="ONE-OFF ENTRY">
      <form onSubmit={submit} className="space-y-5">
        <div>
          <div className="mb-2 flex items-center justify-between">
            <FieldLabel>TEAMS</FieldLabel>
            <button
              type="button"
              onClick={() => setTeamIds(allOn ? [] : data.teams.map((t) => t.id))}
              className="font-pixel text-[8px] leading-none text-dust hover:text-bone"
            >
              {allOn ? "NONE" : "ALL"}
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {data.teams.map((t) => {
              const on = teamIds.includes(t.id);
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleTeam(t.id)}
                  className={cn(
                    "flex items-center gap-2 px-3 py-2.5 text-sm ring-2 ring-inset",
                    on ? "bg-signal text-void ring-signal" : "bg-void text-bone ring-hairline hover:ring-dust"
                  )}
                >
                  <TeamSwatch color={t.color} />
                  {t.name}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <FieldLabel htmlFor="earner">FOR</FieldLabel>
          <PixelSelect id="earner" value={earnerKey} onChange={(e) => setEarnerKey(e.target.value)}>
            <option value="">Choose what they earned...</option>
            {POINTS_BLOCKS.map((b) => (
              <optgroup key={b.key} label={b.label}>
                {earners
                  .filter((e) => e.block === b.key)
                  .map((e) => (
                    <option key={e.key} value={e.key}>
                      {signed(e.points)} {e.label}
                      {e.per ? ` (per ${e.per})` : ""}
                    </option>
                  ))}
              </optgroup>
            ))}
            <option value={CUSTOM}>Custom entry...</option>
          </PixelSelect>
        </div>

        {custom ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="amount">POINTS (NEGATIVE TO DEDUCT)</FieldLabel>
              <PixelInput id="amount" type="number" inputMode="numeric" step={1} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="e.g. 3 or -2" />
            </div>
            <div>
              <FieldLabel htmlFor="block">COUNTS TOWARDS</FieldLabel>
              <PixelSelect id="block" value={block} onChange={(e) => setBlock(e.target.value as PointsBlock)}>
                <option value="">Choose a block...</option>
                {POINTS_BLOCKS.map((b) => (
                  <option key={b.key} value={b.key}>
                    {b.label}
                  </option>
                ))}
              </PixelSelect>
            </div>
          </div>
        ) : (
          earnerKey && (
            <div className="max-w-[12rem]">
              <FieldLabel htmlFor="quantity">HOW MANY TIMES</FieldLabel>
              <PixelInput
                id="quantity"
                type="number"
                inputMode="numeric"
                min={1}
                max={MAX_QUANTITY}
                step={1}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
              />
            </div>
          )
        )}

        <div>
          <FieldLabel htmlFor="note">NOTE {custom ? "(REQUIRED)" : "(OPTIONAL)"}</FieldLabel>
          <PixelInput
            id="note"
            value={note}
            maxLength={200}
            onChange={(e) => setNote(e.target.value)}
            placeholder={custom ? "What are these points for?" : "e.g. Show 2, or vs Team 3"}
          />
        </div>

        {/* What will happen, in one line, before it does. */}
        {preview && teamIds.length > 0 && (
          <p className="font-pixel text-[9px] leading-[1.8] text-bone">
            {preview.ok ? (
              <>
                <span className={preview.values.amount < 0 ? "text-[#F07050]" : "text-signal"}>
                  {signed(preview.values.amount)}
                </span>{" "}
                EACH TO {teamIds.length} TEAM{teamIds.length > 1 ? "S" : ""} &middot;{" "}
                {POINTS_BLOCKS.find((b) => b.key === preview.values.block)?.label.toUpperCase()}
              </>
            ) : (
              <span className="text-dust">{preview.error}</span>
            )}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-4">
          <PixelButton type="submit" loading={action.pending} disabled={teamIds.length === 0 || !preview?.ok}>
            ADD POINTS
          </PixelButton>
        </div>
        {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}
        {done && <Notice tone="info" onDismiss={() => setDone(null)}>{done}</Notice>}
      </form>
    </Panel>
  );
}
