"use client";

import type { ReactNode } from "react";
import { StandingsTabs } from "@/components/v2/standings-tabs";
import { PageHeading } from "@/components/v2/ui";

/**
 * The frame every STANDINGS page shares, so switching sub-tabs keeps the tabs,
 * the heading and the content in the same place. Wide content (the bracket)
 * scrolls sideways inside it.
 */
export function StandingsPage({
  kicker,
  title,
  sub,
  children,
}: {
  kicker: string;
  title: string;
  sub: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <StandingsTabs />
      <PageHeading kicker={kicker} title={title}>
        {sub}
      </PageHeading>
      {children}
    </div>
  );
}
