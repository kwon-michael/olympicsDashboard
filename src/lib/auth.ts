import type { UserRole } from "@/lib/types";

// Anyone can make an account, and it starts as a player ("participant" in the
// database, the name it had in 2026): they can play Torch Run and nothing
// else. An admin makes captains and other admins by hand, on the USERS tab.
//
// An account captains a team by being linked to it (vo_teams.captain_user_id),
// not by its role, so an admin can captain a team as well.

/** What each role is called on screen. */
export const ROLE_LABELS: Record<UserRole, string> = {
  participant: "PLAYER",
  // Left over from 2026: the same as a player here.
  volunteer: "PLAYER",
  captain: "CAPTAIN",
  admin: "ADMIN",
};

/** Any account with a profile can sign in. */
export function canSignIn(role: UserRole | null | undefined): boolean {
  return !!role && role in ROLE_LABELS;
}

/** The captain's screen: captains, and admins looking in. */
export function canAccessCaptainPath(role: UserRole | null | undefined): boolean {
  return role === "captain" || role === "admin";
}

/** The control panel is admins only. */
export function canAccessAdminPath(role: UserRole | null | undefined): boolean {
  return role === "admin";
}

/** Where an account lands after signing in, unless a ?redirect= says otherwise. */
export function landingPath(role: UserRole | null | undefined): string {
  if (role === "admin") return "/admin";
  return role === "captain" ? "/captain" : "/play";
}

/** A ?redirect= that stays on this site, or null. */
export function safeRedirect(path: string | null): string | null {
  return path && /^\/(?![/\\])/.test(path) ? path : null;
}
