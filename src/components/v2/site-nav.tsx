"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAppStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { PUBLIC_PAGES } from "@/lib/vo/nav";

/**
 * The header's menu: the public pages, then the signed-in account's own page
 * (the control panel for an admin, the team page for a captain) or SIGN IN.
 */
export function SiteNav() {
  const pathname = usePathname();
  const user = useAppStore((s) => s.user);

  const account =
    user?.role === "admin"
      ? { href: "/admin", label: "ADMIN" }
      : user?.role === "captain"
        ? { href: "/captain", label: "CAPTAIN" }
        : null;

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
        <Link key={p.href} href={p.href} className={linkClass(p.href)}>
          {p.label}
        </Link>
      ))}
      {account ? (
        <>
          <Link
            href={account.href}
            className={cn(
              "pixel-press pixel-drop font-pixel ml-1 bg-void px-3 py-2.5 text-[8px] leading-none text-signal ring-2 ring-signal ring-inset hover:bg-signal hover:text-void sm:text-[10px]",
              pathname.startsWith(account.href) && "bg-signal text-void"
            )}
          >
            {account.label}
          </Link>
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
