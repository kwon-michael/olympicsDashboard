"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/** The control panel's sections. Each phase adds its own. */
const TABS = [{ href: "/admin", label: "SETUP" }];

export function AdminTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Control panel" className="mb-8 flex flex-wrap gap-1 border-b-4 border-hairline pb-3">
      <span className="font-pixel mr-3 self-center text-[8px] leading-none text-dust">CONTROL</span>
      {TABS.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          className={cn(
            "font-pixel px-3 py-2 text-[8px] leading-none sm:text-[9px]",
            pathname === t.href ? "bg-signal text-void" : "text-dust hover:text-bone"
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
