"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { STANDINGS_PAGES } from "@/lib/vo/nav";
import { cn } from "@/lib/utils";

/** The row of sub-tabs across the top of every STANDINGS page. */
export function StandingsTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Standings" className="mb-8 flex flex-wrap gap-2 border-b-4 border-hairline pb-4">
      {STANDINGS_PAGES.map((p) => {
        const current = pathname === p.href || pathname.startsWith(p.href + "/");
        return (
          <Link
            key={p.href}
            href={p.href}
            aria-current={current ? "page" : undefined}
            className={cn(
              "font-pixel px-2 py-3 text-[8px] leading-none ring-2 ring-inset min-[400px]:px-3 min-[400px]:text-[10px] sm:px-4 sm:text-[11px]",
              current ? "bg-signal text-void ring-signal" : "bg-void text-bone ring-hairline hover:ring-signal"
            )}
          >
            {p.label}
          </Link>
        );
      })}
    </nav>
  );
}
