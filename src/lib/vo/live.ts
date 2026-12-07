"use client";

// ============================================
// useLive — every Virtualympics screen's view of the shared state
// ============================================
// A page asks for some data and names the tables it comes from:
//
//   const teams = useLive("teams", ["vo_teams", "vo_players"], fetchTeams);
//
// and gets a React Query result that refetches whenever any of those tables
// changes, on anybody's screen. The rules:
//
//   * One Realtime channel per table for the whole tab, however many
//     components are watching it, torn down when the last one unmounts.
//   * A change refetches rather than patching the cached rows in place. A
//     refetch is a few ms against Supabase and can't drift; patching would mean
//     re-implementing every query's joins and filters on the client.
//   * Every time a channel (re)connects, everything watching it refetches. That
//     covers the gap between the first fetch and the subscription going live,
//     and it is the resync after a dropped connection: Supabase rejoins the
//     channel on its own, and anything missed while it was down is picked up by
//     the refetch.
//   * A tab coming back into view refetches too, since a backgrounded tab's
//     socket can be throttled or dropped by the browser without saying so.
//
// RLS applies to Realtime as well as to queries, so a hidden lineup's changes
// are only delivered to the people who could read it anyway.

import { useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import type { VoTable } from "@/lib/vo/types";

type Listener = () => void;

interface ChannelEntry {
  listeners: Set<Listener>;
  teardown: () => void;
}

const channels = new Map<VoTable, ChannelEntry>();

function watchTable(table: VoTable, listener: Listener): () => void {
  let entry = channels.get(table);
  if (!entry) {
    const supabase = createClient();
    const listeners = new Set<Listener>();
    const fire = () => listeners.forEach((l) => l());
    const channel = supabase
      .channel(`vo-live:${table}`)
      .on("postgres_changes", { event: "*", schema: "public", table }, fire)
      .subscribe((status) => {
        if (status === "SUBSCRIBED") fire();
      });
    entry = {
      listeners,
      teardown: () => {
        supabase.removeChannel(channel);
      },
    };
    channels.set(table, entry);
  }

  const current = entry;
  current.listeners.add(listener);
  return () => {
    current.listeners.delete(listener);
    if (current.listeners.size === 0) {
      current.teardown();
      channels.delete(table);
    }
  };
}

/** The query-key prefix every live query shares, for a blanket resync. */
export const LIVE_KEY = "vo-live";

export function useLive<T>(
  key: string | readonly unknown[],
  tables: readonly VoTable[],
  fetcher: (supabase: SupabaseClient) => Promise<T>,
  options: { enabled?: boolean } = {}
) {
  const queryClient = useQueryClient();
  const queryKey = [LIVE_KEY, ...(Array.isArray(key) ? key : [key])];
  const keyString = JSON.stringify(queryKey);
  const tableString = tables.join(",");

  const query = useQuery({
    queryKey,
    queryFn: () => fetcher(createClient()),
    // Realtime decides when this is stale, not a timer.
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: true,
    enabled: options.enabled ?? true,
  });

  // A burst of row changes (one action can touch several rows) becomes one
  // refetch rather than one per row.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (options.enabled === false) return;
    const key = JSON.parse(keyString) as unknown[];
    const refetch = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        queryClient.invalidateQueries({ queryKey: key, exact: true });
      }, 60);
    };

    const unwatch = (tableString.split(",") as VoTable[]).map((t) =>
      watchTable(t, refetch)
    );
    const onVisible = () => {
      if (document.visibilityState === "visible") refetch();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      unwatch.forEach((u) => u());
      document.removeEventListener("visibilitychange", onVisible);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [keyString, tableString, queryClient, options.enabled]);

  return query;
}

/** Unwraps a Supabase response inside a fetcher, throwing on error. */
export function rows<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}
