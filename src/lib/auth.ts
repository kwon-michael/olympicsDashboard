import type { UserRole } from "@/lib/types";

// Who can sign in to the Virtualympics: admins, who run the event from
// /admin, and captains, who act for their own team from /captain. Anyone else
// may hold an account (volunteer and participant accounts from 2026 still
// exist) but can't sign in.
//
// An account captains a team by being linked to it (vo_teams.captain_user_id),
// not by its role, so an admin can captain a team as well.
export const SIGN_IN_ROLES: UserRole[] = ["admin", "captain"];

export function canSignIn(role: UserRole | null | undefined): boolean {
  return !!role && SIGN_IN_ROLES.includes(role);
}

export function isCaptain(role: UserRole | null | undefined): boolean {
  return role === "captain";
}

/** The control panel is admins only. */
export function canAccessAdminPath(role: UserRole | null | undefined): boolean {
  return role === "admin";
}

/** Where an account lands after signing in, unless a ?redirect= says otherwise. */
export function landingPath(role: UserRole | null | undefined): string {
  return role === "admin" ? "/admin" : "/captain";
}
