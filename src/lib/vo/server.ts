// ============================================
// The Virtualympics — server-side plumbing for every write
// ============================================
// Server-only. Every Virtualympics write is a server action that goes:
//
//   1. getActor()          who is this, from their session cookie
//   2. requireAdmin / requireTeamActor
//                          are they allowed to do this at all
//   3. the rule check      (in the action, using the pure modules in lib/vo)
//   4. writer(actor, …)    write with the service role, tagged for the audit
//
// The browser never writes: the vo_* tables have no write policies at all, so
// the service role here is the only way in. That is what makes the server the
// one place a result is decided.
//
// The tag in step 4 is three request headers that the vo_audit_row() trigger
// reads back out of PostgREST's `request.headers`, so every row the action
// touches is logged with who did it and why, in the same transaction as the
// write itself (see supabase/virtualympics.sql).

import { randomUUID } from "node:crypto";
import { createClient as createServiceClient, type SupabaseClient } from "@supabase/supabase-js";
import { createClient as createSessionClient } from "@/lib/supabase/server";
import type { UserRole } from "@/lib/types";

export interface Actor {
  userId: string;
  name: string;
  role: UserRole;
  isAdmin: boolean;
  /** The team this account captains, if any. Admins can captain a team too. */
  captainTeamId: string | null;
}

/** A failure a user should see, as opposed to a bug. */
export class ActionError extends Error {
  constructor(
    message: string,
    /**
     * `conflict` = somebody else got there first; the screen should resync.
     * `needs_confirm` = it changes something locked; ask, then resend with
     * `confirm: true`.
     */
    readonly code:
      | "forbidden"
      | "conflict"
      | "invalid"
      | "frozen"
      | "needs_confirm" = "invalid"
  ) {
    super(message);
  }
}

export type ActionResult<T = null> =
  | { ok: true; data: T }
  | { ok: false; error: string; code: ActionError["code"] };

/**
 * Runs an action body and turns an ActionError into a result the client can
 * show. Anything else is a bug: it's logged and reported generically, so a
 * database message never reaches a captain's phone.
 */
export async function runAction<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (err) {
    if (err instanceof ActionError) {
      return { ok: false, error: err.message, code: err.code };
    }
    console.error("[vo action]", err);
    if (err instanceof DbError && isMissingSchema(err)) {
      return {
        ok: false,
        error:
          "The database is missing an update. Re-run supabase/virtualympics.sql in the Supabase SQL editor, then try again.",
        code: "invalid",
      };
    }
    return {
      ok: false,
      error: "Something went wrong on the server. Try again, or ask an admin.",
      code: "invalid",
    };
  }
}

/** The signed-in user, or null for a visitor. */
export async function getActor(): Promise<Actor | null> {
  const supabase = await createSessionClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const [{ data: profile }, { data: team }] = await Promise.all([
    supabase.from("users").select("role, display_name").eq("id", user.id).maybeSingle(),
    supabase.from("vo_teams").select("id").eq("captain_user_id", user.id).maybeSingle(),
  ]);
  if (!profile) return null;

  const role = profile.role as UserRole;
  return {
    userId: user.id,
    name: profile.display_name,
    role,
    isAdmin: role === "admin",
    captainTeamId: team?.id ?? null,
  };
}

export async function requireAdmin(): Promise<Actor> {
  const actor = await getActor();
  if (!actor?.isAdmin) {
    throw new ActionError("Only an admin can do that.", "forbidden");
  }
  return actor;
}

/**
 * An admin, or the captain of `teamId` while captains aren't frozen. Admins
 * act for any team and are never frozen, which is how they fix things while
 * the panic switch is on.
 */
export async function requireTeamActor(
  db: SupabaseClient,
  teamId: string
): Promise<Actor> {
  const actor = await getActor();
  if (!actor) throw new ActionError("Sign in first.", "forbidden");
  if (actor.isAdmin) return actor;
  if (actor.captainTeamId !== teamId) {
    throw new ActionError("You can only act for your own team.", "forbidden");
  }
  await assertCaptainsNotFrozen(db);
  return actor;
}

export async function assertCaptainsNotFrozen(db: SupabaseClient): Promise<void> {
  const { data } = await db
    .from("vo_settings")
    .select("captains_frozen, freeze_reason")
    .eq("id", 1)
    .maybeSingle();
  if (data?.captains_frozen) {
    throw new ActionError(
      data.freeze_reason
        ? `Captain actions are paused: ${data.freeze_reason}`
        : "Captain actions are paused while an admin fixes something.",
      "frozen"
    );
  }
}

/** A service-role client with nobody attached, for reads inside an action. */
export function reader(): SupabaseClient {
  return serviceClient({});
}

/**
 * A service-role client whose every write is logged as `action` by `actor`.
 * Make one per action: all of its writes share one request id, so the audit
 * log can show them as a single entry.
 */
export function writer(actor: Actor | null, action: string): SupabaseClient {
  return serviceClient({
    "x-vo-actor": actor?.userId ?? "",
    // Header values must be plain ASCII; action names come from code, but be
    // safe about it rather than throw mid-write.
    "x-vo-action": action.replace(/[^\x20-\x7E]/g, "?").slice(0, 200),
    "x-vo-request": randomUUID(),
  });
}

function serviceClient(headers: Record<string, string>): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("Supabase service role is not configured.");
  }
  return createServiceClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers },
  });
}

/** A database error, kept with its code so runAction can recognise it. */
export class DbError extends Error {
  constructor(
    message: string,
    readonly code?: string
  ) {
    super(message);
  }
}

/**
 * The database is behind the code: a column or table the app now uses hasn't
 * been created yet, because the latest virtualympics.sql hasn't been run.
 * 42703 / 42P01 are Postgres' undefined column / table; PGRST204 / PGRST205
 * are PostgREST's "not in the schema cache" for the same two things.
 */
function isMissingSchema(err: DbError): boolean {
  return ["42703", "42P01", "PGRST204", "PGRST205"].includes(err.code ?? "");
}

/** Throws the database error as a bug (not shown to users verbatim). */
export function check<T>(res: {
  data: T;
  error: { message: string; code?: string } | null;
}): T {
  if (res.error) throw new DbError(res.error.message, res.error.code);
  return res.data;
}
