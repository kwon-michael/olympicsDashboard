"use client";

// ============================================
// /admin/audit — every write, who made it and what changed
// ============================================
// Rows from one action are grouped. Newest first, live, in pages of 200.

import { useMemo, useState } from "react";
import { useLive, rows } from "@/lib/vo/live";
import { groupAudit, matchesAudit, showValue, tableLabel, type ActorFilter, type AuditGroup } from "@/lib/vo/audit";
import type { VoAuditEntry } from "@/lib/vo/types";
import { Notice, PageHeading, PixelButton, PixelInput } from "@/components/v2/ui";
import { formatWhen } from "@/lib/vo/format";
import { cn } from "@/lib/utils";

const PAGE = 200;
const MAX_ROWS = 1000;

const FILTERS: { id: ActorFilter; label: string }[] = [
  { id: "all", label: "EVERYONE" },
  { id: "admin", label: "ADMINS" },
  { id: "captain", label: "CAPTAINS" },
  { id: "none", label: "NO ACCOUNT" },
];

export default function AdminAuditPage() {
  const [limit, setLimit] = useState(PAGE);
  const [query, setQuery] = useState("");
  const [actor, setActor] = useState<ActorFilter>("all");

  const { data, isLoading, error } = useLive(["audit", limit], ["vo_audit"], async (s) => {
    const all: VoAuditEntry[] = [];
    // Supabase answers with at most 1000 rows at a time.
    for (let from = 0; from < limit; from += MAX_ROWS) {
      const to = Math.min(limit, from + MAX_ROWS) - 1;
      const part = await s
        .from("vo_audit")
        .select("*")
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to)
        .then(rows<VoAuditEntry[]>);
      all.push(...part);
      if (part.length < to - from + 1) break;
    }
    return all;
  });

  const groups = useMemo(() => groupAudit(data ?? []), [data]);
  const shown = useMemo(() => groups.filter((g) => matchesAudit(g, query, actor)), [groups, query, actor]);
  const maybeMore = (data?.length ?? 0) >= limit;

  return (
    <>
      <PageHeading kicker="CONTROL PANEL" title="AUDIT LOG" />

      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <PixelInput
            type="search"
            placeholder="Search actions, people, teams, values"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="min-w-0 flex-1 sm:min-w-[280px]"
            aria-label="Search the audit log"
          />
          <div className="flex flex-wrap gap-2">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setActor(f.id)}
                aria-pressed={actor === f.id}
                className={cn(
                  "font-pixel px-3 py-3 text-[10px] leading-none ring-2 ring-inset",
                  actor === f.id ? "bg-signal text-void ring-signal" : "bg-void text-dust ring-hairline hover:ring-signal"
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {error && <Notice>Couldn&apos;t load the audit log.</Notice>}
        {isLoading && <p className="font-pixel pixel-blink text-[10px] text-dust">LOADING...</p>}
        {data && shown.length === 0 && <Notice tone="info">Nothing matches.</Notice>}

        <ol className="flex flex-col gap-3">
          {shown.map((g) => (
            <Entry key={g.id} group={g} />
          ))}
        </ol>

        {maybeMore && (
          <div className="flex justify-center">
            <PixelButton variant="outline" size="sm" onClick={() => setLimit((n) => n + PAGE)}>
              LOAD OLDER
            </PixelButton>
          </div>
        )}
      </div>
    </>
  );
}

function Entry({ group }: { group: AuditGroup }) {
  const [open, setOpen] = useState(false);
  const fields = group.rows.reduce((n, r) => n + r.changes.length, 0);

  return (
    <li>
      <section className="pixel-box m-1 bg-panel">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="flex w-full flex-wrap items-baseline gap-x-4 gap-y-1 px-4 py-3 text-left hover:bg-white/5"
        >
          <span className="font-pixel w-4 text-[10px] text-signal">{open ? "-" : "+"}</span>
          <span className="text-sm text-bone">{group.action}</span>
          <span className="text-xs text-dust">
            {group.actorName ? (
              <>
                {group.actorName}
                {group.actorRole && <span className="ml-1 uppercase text-dust/70">({group.actorRole})</span>}
              </>
            ) : (
              "no account"
            )}
          </span>
          <span className="ml-auto text-xs text-dust">{formatWhen(group.at)}</span>
          <span className="font-pixel w-full pl-8 text-[9px] text-dust/70">
            {[...new Set(group.rows.map((r) => tableLabel(r.table)))].join(" · ")}
            {` · ${fields} CHANGE${fields === 1 ? "" : "S"}`}
          </span>
        </button>

        {open && (
          <div className="flex flex-col gap-4 border-t-2 border-hairline px-4 py-4">
            {group.rows.map((r) => (
              <div key={r.id} className="flex flex-col gap-2">
                <p className="font-pixel text-[9px] text-dust">
                  <span
                    className={cn(
                      "mr-2",
                      r.op === "INSERT" && "text-signal",
                      r.op === "DELETE" && "text-[#E4572E]",
                      r.op === "UPDATE" && "text-[#F2C14E]"
                    )}
                  >
                    {r.op === "INSERT" ? "ADDED" : r.op === "DELETE" ? "REMOVED" : "CHANGED"}
                  </span>
                  {tableLabel(r.table)}
                  {r.rowId && <span className="ml-2 text-dust/60">{r.rowId}</span>}
                </p>
                {r.changes.length === 0 ? (
                  <p className="text-xs text-dust/70">No visible change.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[480px] text-left text-xs">
                      <thead>
                        <tr className="font-pixel text-[8px] text-dust">
                          <th className="w-1/5 py-1 pr-3 font-normal">FIELD</th>
                          <th className="w-2/5 py-1 pr-3 font-normal">BEFORE</th>
                          <th className="w-2/5 py-1 font-normal">AFTER</th>
                        </tr>
                      </thead>
                      <tbody>
                        {r.changes.map((c) => (
                          <tr key={c.field} className="border-t border-hairline align-top">
                            <td className="py-1.5 pr-3 text-dust">{c.field}</td>
                            <td className="py-1.5 pr-3 break-all text-[#E4572E]/80">{showValue(c.before, 200)}</td>
                            <td className="py-1.5 break-all text-signal">{showValue(c.after, 200)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </li>
  );
}
