"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAppStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { PUBLIC_PAGES, isCurrentPage } from "@/lib/vo/nav";
import { useTorchVisible } from "@/lib/vo/use-torch-visible";

/**
 * The header's menu: the public pages, then the signed-in account's own page
 * (the game for a player, the team page for a captain, that and the control
 * panel for an admin) or SIGN IN.
 *
 * On a phone there isn't room for all of it on one line, so the public pages
 * drop to a strip of their own under the header (`PublicNavStrip`) and this
 * keeps only the account links.
 */
/** The public pages, without PLAY while Torch Run is hidden from you. */
function useVisiblePages() {
  const torch = useTorchVisible();
  return torch ? PUBLIC_PAGES : PUBLIC_PAGES.filter((p) => p.href !== "/play");
}

export function SiteNav() {
  const pathname = usePathname();
  const user = useAppStore((s) => s.user);
  const pages = useVisiblePages();
  const torch = useTorchVisible();

  // Admins get both: they run the event and can captain a team too.
  const accounts =
    user?.role === "admin"
      ? [
          { href: "/captain", label: "CAPTAIN" },
          { href: "/admin", label: "ADMIN" },
        ]
      : user?.role === "captain"
        ? [{ href: "/captain", label: "CAPTAIN" }]
        : user && torch
          ? [{ href: "/play", label: "PLAY" }]
          : [];

  const linkClass = (href: string) =>
    cn(
      "font-pixel px-2 py-2.5 text-[8px] leading-none sm:px-3 sm:text-[10px]",
      isCurrentPage(href, pathname) ? "bg-signal text-void" : "text-dust hover:text-bone"
    );

  return (
    <nav className="flex shrink-0 items-center gap-1 sm:gap-2" aria-label="Main">
      {pages.map((p) => (
        <Link key={p.href} href={p.href} className={cn(linkClass(p.href), "hidden sm:px-2 2xl:inline-block")}>
          {p.label}
        </Link>
      ))}
      {accounts.length > 0 ? (
        <>
          {accounts.map((account) => (
            <Link
              key={account.href}
              href={account.href}
              className={cn(
                "pixel-press pixel-drop font-pixel ml-1 bg-void px-2.5 py-2.5 text-[8px] leading-none text-signal ring-2 ring-signal ring-inset hover:bg-signal hover:text-void sm:px-3 sm:text-[10px]",
                pathname.startsWith(account.href) && "bg-signal text-void"
              )}
            >
              {account.label}
            </Link>
          ))}
          {/* A plain link: the route signs out and redirects home. */}
          <a href="/auth/signout" className={linkClass("/auth/signout")}>
            SIGN OUT
          </a>
        </>
      ) : (
        <Link
          href="/login"
          className="pixel-press pixel-drop font-pixel ml-1 bg-void px-3 py-2.5 text-[8px] leading-none text-signal ring-2 ring-signal ring-inset hover:bg-signal hover:text-void sm:text-[10px]"
        >
          SIGN IN
        </Link>
      )}
    </nav>
  );
}

/** The public pages as a row of their own, under the header, below desktop width. */
export function PublicNavStrip() {
  const pathname = usePathname();
  const pages = useVisiblePages();
  return (
    <nav aria-label="Pages" className="flex gap-1 overflow-x-auto border-t-4 border-hairline px-3 py-2 2xl:hidden">
      {pages.map((p) => (
        <Link
          key={p.href}
          href={p.href}
          className={cn(
            "font-pixel shrink-0 px-3 py-2.5 text-[10px] leading-none",
            isCurrentPage(p.href, pathname)
              ? "bg-signal text-void"
              : "text-dust hover:text-bone"
          )}
        >
          {p.label}
        </Link>
      ))}
    </nav>
  );
}
