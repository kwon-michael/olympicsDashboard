"use client";

// ============================================
// MatchesAdmin — schedule matches, make their drafts, enter results
// ============================================

import { useMemo, useState } from "react";
import Link from "next/link";
import { useLive, rows } from "@/lib/vo/live";
import { MATCHES } from "@/lib/vo/queries";
import { useAction } from "@/lib/vo/use-action";
import { createDraft, createMatch, deleteDraft, deleteMatch, setMatchCancelled } from "@/lib/vo/actions/matches";
import { seriesFormat } from "@/lib/vo/results";
import type { MatchBlock, VoEarner } from "@/lib/vo/types";
import { BLOCK_NAMES, MatchRow } from "@/components/v2/match-row";
import { ResultEditor } from "@/components/v2/admin/result-editor";
import { FieldLabel, LoadingBlock, Notice, Panel, PixelButton, PixelInput, PixelSelect } from "@/components/v2/ui";

const BLOCKS: MatchBlock[] = ["block1", "block2", "duel"];

export function MatchesAdmin() {
  const { data, isLoading } = useLive(MATCHES.key, MATCHES.tables, MATCHES.fetch);
  const { data: earners } = useLive("earners", ["vo_earners"], async (s) =>
    s.from("vo_earners").select("*").then(rows<VoEarner[]>)
  );
  const action = useAction();
  const [resultFor, setResultFor] = useState<string | null>(null);
  const [showCancelled, setShowCancelled] = useState(false);
  const teamById = useMemo(() => new Map((data?.teams ?? []).map((t) => [t.id, t])), [data]);

  if (isLoading || !data) return <LoadingBlock />;

  const visible = data.matches.filter((m) => showCancelled || m.status !== "cancelled");
  const cancelled = data.matches.length - data.matches.filter((m) => m.status !== "cancelled").length;

  return (
    <div className="space-y-6">
      <CreateMatchForm teams={data.teams} />

      {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}

      {cancelled > 0 && (
        <label className="flex items-center gap-2 text-xs text-dust">
          <input type="checkbox" checked={showCancelled} onChange={(e) => setShowCancelled(e.target.checked)} />
          Show {cancelled} cancelled match{cancelled === 1 ? "" : "es"}
        </label>
      )}

      {BLOCKS.map((block) => {
        const list = visible.filter((m) => m.block === block);
        if (list.length === 0) return null;
        return (
          <section key={block}>
            <h2 className="font-pixel mb-3 text-[10px] leading-none text-dust sm:text-xs">{BLOCK_NAMES[block]}</h2>
            <div className="pixel-box m-1 grid gap-1 bg-hairline">
              {list.map((m) => {
                const draft = data.drafts.get(m.id);
                const live = m.status !== "cancelled";
                const hasTeams = !!m.team_a_id && !!m.team_b_id;
                return (
                  <div key={m.id}>
                    <MatchRow match={m} teamById={teamById}>
                      {live && !draft && hasTeams && (
                        <PixelButton size="sm" disabled={action.pending} onClick={() => action.run(() => createDraft(m.id))}>
                          MAKE DRAFT
                        </PixelButton>
                      )}
                      {draft && (
                        <Link
                          href={`/draft/${draft.id}`}
                          className="pixel-press font-pixel bg-signal px-3 py-2.5 text-[10px] leading-none text-void hover:bg-signal-bright"
                        >
                          OPEN DRAFT
                        </Link>
                      )}
                      {live && hasTeams && seriesFormat(m.block) && (
                        <PixelButton size="sm" variant="outline" onClick={() => setResultFor(resultFor === m.id ? null : m.id)}>
                          RESULT
                        </PixelButton>
                      )}
                      {draft && live && draft.status === "pending" && (
                        <PixelButton
                          size="sm"
                          variant="ghost"
                          disabled={action.pending}
                          onClick={() => action.run((confirm) => deleteDraft(draft.id, confirm))}
                        >
                          DELETE DRAFT
                        </PixelButton>
                      )}
                      {live ? (
                        <PixelButton
                          size="sm"
                          variant="ghost"
                          disabled={action.pending}
                          onClick={() => action.run((confirm) => setMatchCancelled(m.id, true, confirm))}
                        >
                          CANCEL
                        </PixelButton>
                      ) : (
                        <>
                          <PixelButton size="sm" variant="ghost" disabled={action.pending} onClick={() => action.run(() => setMatchCancelled(m.id, false))}>
                            RESTORE
                          </PixelButton>
                          <PixelButton
                            size="sm"
                            variant="danger"
                            disabled={action.pending}
                            onClick={() => {
                              if (window.confirm("Delete this match for good? Its draft goes with it.")) {
                                action.run(() => deleteMatch(m.id));
                              }
                            }}
                          >
                            DELETE
                          </PixelButton>
                        </>
                      )}
                    </MatchRow>
                    {resultFor === m.id && hasTeams && (
                      <div className="bg-panel px-4 pb-4">
                        <ResultEditor
                          key={JSON.stringify(m.result)}
                          match={m}
                          draft={draft}
                          teamById={teamById}
                          games={data.games}
                          earners={earners ?? []}
                          onDone={() => setResultFor(null)}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}

      {data.matches.length === 0 && (
        <Notice tone="info">No matches yet.</Notice>
      )}
    </div>
  );
}

function CreateMatchForm({ teams }: { teams: { id: string; name: string }[] }) {
  const action = useAction();
  const [block, setBlock] = useState<MatchBlock>("block1");
  const [round, setRound] = useState("1");
  const [teamA, setTeamA] = useState("");
  const [teamB, setTeamB] = useState("");
  const [when, setWhen] = useState("");
  const [added, setAdded] = useState(false);

  return (
    <Panel title="ADD A MATCH">
      <form
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[1.3fr_0.6fr_1fr_1fr_1.2fr_auto] lg:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          setAdded(false);
          action
            .run(() =>
              createMatch({
                block,
                round: Number(round),
                teamAId: teamA,
                teamBId: teamB,
                scheduledAt: when ? new Date(when).toISOString() : null,
              })
            )
            .then((r) => {
              if (r.ok) {
                setTeamA("");
                setTeamB("");
                setAdded(true);
              }
            });
        }}
      >
        <div>
          <FieldLabel htmlFor="m-block">BLOCK</FieldLabel>
          <PixelSelect id="m-block" value={block} onChange={(e) => setBlock(e.target.value as MatchBlock)}>
            {BLOCKS.map((b) => (
              <option key={b} value={b}>
                {BLOCK_NAMES[b]}
              </option>
            ))}
          </PixelSelect>
        </div>
        <div>
          <FieldLabel htmlFor="m-round">ROUND</FieldLabel>
          <PixelInput id="m-round" type="number" min={1} max={20} value={round} onChange={(e) => setRound(e.target.value)} />
        </div>
        <div>
          <FieldLabel htmlFor="m-a">TEAM</FieldLabel>
          <PixelSelect id="m-a" value={teamA} onChange={(e) => setTeamA(e.target.value)}>
            <option value="">Pick</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id} disabled={t.id === teamB}>
                {t.name}
              </option>
            ))}
          </PixelSelect>
        </div>
        <div>
          <FieldLabel htmlFor="m-b">VS TEAM</FieldLabel>
          <PixelSelect id="m-b" value={teamB} onChange={(e) => setTeamB(e.target.value)}>
            <option value="">Pick</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id} disabled={t.id === teamA}>
                {t.name}
              </option>
            ))}
          </PixelSelect>
        </div>
        <div>
          <FieldLabel htmlFor="m-when">START (OPTIONAL)</FieldLabel>
          <PixelInput id="m-when" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
        </div>
        <PixelButton type="submit" loading={action.pending} disabled={!teamA || !teamB}>
          ADD
        </PixelButton>
      </form>
      <div className="mt-3 space-y-2">
        {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}
        {added && <Notice tone="info" onDismiss={() => setAdded(false)}>Match added.</Notice>}
      </div>
    </Panel>
  );
}
