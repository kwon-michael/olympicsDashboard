// Account types, shared with the sign-in flow. The Virtualympics' own rows
// (teams, drafts, points, …) are typed in lib/vo/types.ts.

export type UserRole = "participant" | "volunteer" | "admin" | "captain";

export interface User {
  id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  display_name: string;
  avatar_url: string | null;
  role: UserRole;
  profile_completed: boolean;
  created_at: string;
}
