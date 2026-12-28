/**
 * The Virtualympics' public pages, in menu order — the header's menu and the
 * front door's stage select both read this. Each phase adds its page here as it
 * lands, so neither ever offers a page that isn't there yet.
 *
 * A plain module (not a client component) so server components can read it.
 *
 * STANDINGS opens the points table, and the rest of the week's results sit
 * beside it as its sub-tabs (STANDINGS_PAGES).
 */
export const PUBLIC_PAGES: { href: string; label: string }[] = [
  { href: "/play", label: "PLAY" },
  { href: "/format", label: "FORMAT" },
  { href: "/leaderboard", label: "STANDINGS" },
  { href: "/teams", label: "TEAMS" },
  { href: "/games", label: "GAMES" },
];

/** STANDINGS' sub-tabs, in order. The first is where STANDINGS goes. */
export const STANDINGS_PAGES: { href: string; label: string }[] = [
  { href: "/leaderboard", label: "LEADERBOARD" },
  { href: "/matches", label: "MATCHES" },
  { href: "/duels", label: "DUELS" },
  { href: "/bracket", label: "BRACKET" },
];

/** Is the menu entry for `href` the page you're on? STANDINGS is, on any of its sub-tabs. */
export function isCurrentPage(href: string, pathname: string): boolean {
  const on = (h: string) => pathname === h || pathname.startsWith(h + "/");
  return href === STANDINGS_PAGES[0].href ? STANDINGS_PAGES.some((p) => on(p.href)) : on(href);
}
