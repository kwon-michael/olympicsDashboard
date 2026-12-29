"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Notice, PixelSelect } from "@/components/v2/ui";
import { ROLE_LABELS } from "@/lib/auth";
import { useAppStore } from "@/lib/store";
import type { UserRole } from "@/lib/types";
import { setTeamCaptain } from "@/lib/vo/actions/setup";
import { setUserRole } from "@/lib/vo/actions/users";
import { LIVE_KEY } from "@/lib/vo/live";
import type { Account } from "@/lib/vo/queries";
import type { VoTeam } from "@/lib/vo/types";
import { useAction } from "@/lib/vo/use-action";

const ROLES: UserRole[] = ["participant", "captain", "admin"];

/** One account's role, and the team it captains if its role can. */
export function AccountControls({ account, teams }: { account: Account; teams: VoTeam[] }) {
  const action = useAction();
  const queryClient = useQueryClient();
  const me = useAppStore((s) => s.user?.id);
  const isMe = account.id === me;
  const team = teams.find((t) => t.captain_user_id === account.id);
  const role = account.role === "volunteer" ? "participant" : account.role;

  // Accounts aren't in Realtime, so a change here refetches by hand.
  const run = async (call: Parameters<typeof action.run>[0]) => {
    const res = await action.run(call);
    if (res.ok) void queryClient.invalidateQueries({ queryKey: [LIVE_KEY] });
  };

  return (
    <div className="flex w-full flex-col gap-2 sm:w-auto">
      <div className="flex gap-2">
        <PixelSelect
          aria-label={`Role for ${account.display_name}`}
          className="sm:w-32"
          value={role}
          disabled={isMe || action.pending}
          title={isMe ? "Another admin has to change yours" : undefined}
          onChange={(e) => {
            // Read the choice now: by the time "are you sure?" is answered, the
            // box has snapped back to the current role.
            const next = e.target.value as UserRole;
            run((confirm) => setUserRole(account.id, next, confirm));
          }}
        >
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABELS[r]}
            </option>
          ))}
        </PixelSelect>
        {/* Keeps its space when hidden, so the rows line up. */}
        <PixelSelect
          aria-label={`Team for ${account.display_name}`}
          className={role === "participant" ? "invisible sm:w-44" : "sm:w-44"}
          value={team?.id ?? ""}
          disabled={action.pending || role === "participant"}
          onChange={(e) => {
            const id = e.target.value;
            const next = teams.find((t) => t.id === id);
            if (next?.captain_user_id && !window.confirm(`${next.name} already has a captain. Replace them?`)) return;
            run(() => (id ? setTeamCaptain(id, account.id) : setTeamCaptain(team!.id, null)));
          }}
        >
          <option value="">No team</option>
          {teams.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
              {t.captain_user_id && t.captain_user_id !== account.id ? " (taken)" : ""}
            </option>
          ))}
        </PixelSelect>
      </div>
      {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}
    </div>
  );
}
