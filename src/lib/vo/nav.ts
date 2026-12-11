/**
 * The Virtualympics' public pages, in menu order — the header's menu and the
 * front door's stage select both read this. Each phase adds its page here as it
 * lands, so neither ever offers a page that isn't there yet.
 *
 * A plain module (not a client component) so server components can read it.
 */
export const PUBLIC_PAGES: { href: string; label: string }[] = [
  { href: "/format", label: "FORMAT" },
  { href: "/leaderboard", label: "STANDINGS" },
  { href: "/matches", label: "MATCHES" },
  { href: "/duels", label: "DUELS" },
  { href: "/bracket", label: "BRACKET" },
  { href: "/teams", label: "TEAMS" },
  { href: "/games", label: "GAMES" },
];
