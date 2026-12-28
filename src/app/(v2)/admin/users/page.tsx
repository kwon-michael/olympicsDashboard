"use client";

// ============================================
// /admin/users — every account, its role and its team
// ============================================
// Everyone signs up as a player. Captains and admins are made here.

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AccountControls } from "@/components/v2/admin/account-controls";
import { LoadingBlock, Notice, PageHeading, Panel, PixelButton, PixelInput } from "@/components/v2/ui";
import { ROLE_LABELS } from "@/lib/auth";
import { useAppStore } from "@/lib/store";
import { formatWhen } from "@/lib/vo/format";
import { LIVE_KEY, useLive } from "@/lib/vo/live";
import { fetchAccounts, fetchTeamsOnly, type Account } from "@/lib/vo/queries";
import type { VoTeam } from "@/lib/vo/types";
import { cn } from "@/lib/utils";

const FILTERS = ["ALL", "PLAYER", "CAPTAIN", "ADMIN"];

export default function AdminUsersPage() {
  const { data: accounts, error } = useLive("accounts", ["vo_teams"], fetchAccounts);
  const { data: teams = [] } = useLive("teams-only", ["vo_teams"], fetchTeamsOnly);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("ALL");

  const q = query.trim().toLowerCase();
  const matches = (a: Account) =>
    (filter === "ALL" || ROLE_LABELS[a.role] === filter) && `${a.display_name} ${a.email}`.toLowerCase().includes(q);
  const shown = accounts?.filter(matches) ?? [];

  return (
    <>
      <PageHeading kicker="CONTROL PANEL" title="USERS" />
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <PixelInput
            type="search"
            placeholder="Search names and emails"
            aria-label="Search accounts"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="min-w-0 flex-1 sm:min-w-[280px]"
          />
          <div className="flex flex-wrap gap-2">
            {FILTERS.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                aria-pressed={filter === f}
                className={cn(
                  "font-pixel px-3 py-3 text-[10px] leading-none ring-2 ring-inset",
                  filter === f ? "bg-signal text-void ring-signal" : "bg-void text-dust ring-hairline hover:ring-signal"
                )}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        {error ? (
          <Notice>Couldn&apos;t load the accounts.</Notice>
        ) : !accounts ? (
          <LoadingBlock />
        ) : (
          <Panel title={`ACCOUNTS (${shown.length})`}>
            {shown.length === 0 && <p className="py-4 text-sm text-dust">Nobody matches.</p>}
            <ul className="divide-y-2 divide-hairline">
              {shown.map((a) => (
                <UserRow key={a.id} account={a} teams={teams} />
              ))}
            </ul>
          </Panel>
        )}
      </div>
    </>
  );
}

function UserRow({ account, teams }: { account: Account; teams: VoTeam[] }) {
  const queryClient = useQueryClient();
  const isMe = useAppStore((s) => s.user?.id === account.id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remove = async () => {
    if (!window.confirm(`Delete ${account.display_name}'s account and their Torch Run scores? This can't be undone.`)) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/delete-user", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: account.id }),
      });
      if (!res.ok) setError((await res.json().catch(() => null))?.error ?? "Couldn't remove that account.");
      else await queryClient.invalidateQueries({ queryKey: [LIVE_KEY] });
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="flex flex-col gap-2 py-4">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 basis-56">
          <p className="truncate text-sm text-bone">
            {account.display_name}
            {isMe && <span className="font-pixel ml-2 text-[9px] text-signal">YOU</span>}
          </p>
          <p className="mt-1 truncate text-xs text-dust">{account.email}</p>
          <p className="mt-1 text-xs text-dust/70">Joined {formatWhen(account.created_at)}</p>
        </div>
        <AccountControls account={account} teams={teams} />
        <PixelButton size="sm" variant="ghost" onClick={remove} loading={busy} disabled={isMe} className="hover:text-[#F07050]">
          REMOVE
        </PixelButton>
      </div>
      {error && <Notice onDismiss={() => setError(null)}>{error}</Notice>}
    </li>
  );
}
