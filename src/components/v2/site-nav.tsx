"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAppStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { PUBLIC_PAGES } from "@/lib/vo/nav";

/**
 * The header's menu: the public pages, then the signed-in account's own page
 * (the team page for a captain; that and the control panel for an admin) or SIGN IN.
 *
 * On a phone there isn't room for all of it on one line, so the public pages
 * drop to a strip of their own under the header (`PublicNavStrip`) and this
 * keeps only the account links.
 */
export function SiteNav() {
  const pathname = usePathname();
  const user = useAppStore((s) => s.user);

  // Admins get both: they run the event and can captain a team too.
  const accounts =
    user?.role === "admin"
      ? [
          { href: "/captain", label: "CAPTAIN" },
          { href: "/admin", label: "ADMIN" },
        ]
      : user?.role === "captain"
        ? [{ href: "/captain", label: "CAPTAIN" }]
        : [];

  const linkClass = (href: string) =>
    cn(
      "font-pixel px-2 py-2.5 text-[8px] leading-none sm:px-3 sm:text-[10px]",
      pathname === href || pathname.startsWith(href + "/")
        ? "bg-signal text-void"
        : "text-dust hover:text-bone"
    );

  return (
    <nav className="flex shrink-0 items-center gap-1 sm:gap-2" aria-label="Main">
      {PUBLIC_PAGES.map((p) => (
        <Link key={p.href} href={p.href} className={cn(linkClass(p.href), "hidden 2xl:inline-block")}>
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
  return (
    <nav aria-label="Pages" className="flex gap-1 overflow-x-auto border-t-4 border-hairline px-3 py-2 2xl:hidden">
      {PUBLIC_PAGES.map((p) => (
        <Link
          key={p.href}
          href={p.href}
          className={cn(
            "font-pixel shrink-0 px-3 py-2.5 text-[10px] leading-none",
            pathname === p.href || pathname.startsWith(p.href + "/")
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
