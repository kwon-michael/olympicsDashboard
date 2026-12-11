"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/** The control panel's sections. Each phase adds its own. */
const TABS = [
  { href: "/admin", label: "SETUP" },
  { href: "/admin/points", label: "POINTS" },
  { href: "/admin/matches", label: "MATCHES" },
  { href: "/admin/duels", label: "DUELS" },
  { href: "/admin/bracket", label: "BRACKET" },
  { href: "/admin/random-draw", label: "RANDOM DRAW" },
];

export function AdminTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Control panel" className="mb-8 flex flex-wrap items-center gap-2 border-b-4 border-hairline pb-4">
      <span className="font-pixel mr-2 text-[9px] leading-none text-dust">CONTROL PANEL</span>
      {TABS.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          className={cn(
            "font-pixel px-4 py-3 text-[11px] leading-none ring-2 ring-inset sm:text-xs",
            pathname === t.href
              ? "bg-signal text-void ring-signal"
              : "bg-void text-bone ring-hairline hover:ring-signal"
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
