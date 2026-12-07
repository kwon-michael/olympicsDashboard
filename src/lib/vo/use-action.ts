"use client";

// ============================================
// useAction — calling a server action from a screen
// ============================================
// Wraps a Virtualympics server action with the three things every caller needs:
//
//   * a pending flag, so a button can't be pressed twice while one is in flight
//     (the server rejects the second anyway; this just stops it being sent)
//   * the confirmation round-trip: when the server answers `needs_confirm`
//     (the change touches something locked), ask, and resend with confirm
//   * a resync on `conflict`: someone else got there first, so every live
//     query refetches and the screen shows what actually happened

import { useCallback, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { LIVE_KEY } from "@/lib/vo/live";
import type { ActionResult } from "@/lib/vo/server";

export function useAction() {
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(
    async <T>(
      call: (confirm: boolean) => Promise<ActionResult<T>>
    ): Promise<ActionResult<T>> => {
      setPending(true);
      setError(null);
      try {
        let result = await call(false);
        if (!result.ok && result.code === "needs_confirm") {
          if (!window.confirm(result.error)) return result;
          result = await call(true);
        }
        if (!result.ok) {
          setError(result.error);
          if (result.code === "conflict") {
            queryClient.invalidateQueries({ queryKey: [LIVE_KEY] });
          }
        }
        return result;
      } catch {
        // The request itself failed: offline, or the server is restarting.
        const message = "Couldn't reach the server. Check your connection and try again.";
        setError(message);
        return { ok: false, error: message, code: "invalid" };
      } finally {
        setPending(false);
      }
    },
    [queryClient]
  );

  return { run, pending, error, clearError: () => setError(null) };
}
