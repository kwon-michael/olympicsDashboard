// ============================================
// The sign-in screens
// ============================================
// Deliberately plain: one framed box on the dark background, a title, the
// fields and one big button. Everything is sized up from the rest of the site
// (larger labels, inputs and button) because these are screens people fill in
// on a phone, often in a hurry, and the bitmap face is hard to read small.

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function AuthScreen({
  kicker,
  title,
  children,
  footer,
  wide,
}: {
  /** The small line over the title, e.g. "PLAYER LOGIN". */
  kicker: string;
  title: string;
  children: ReactNode;
  /** The line under the box, e.g. the link to the other screen. */
  footer?: ReactNode;
  /** A wider box, for the longer sign-up form. */
  wide?: boolean;
}) {
  return (
    <section className="flex min-h-[calc(100svh-7rem)] sm:min-h-[calc(100svh-4rem)] items-center justify-center px-4 py-12">
      <div className={cn("w-full", wide ? "max-w-xl" : "max-w-lg")}>
        <div className="pixel-box m-1 bg-panel">
          <header className="border-b-4 border-hairline px-6 py-7 text-center sm:px-10">
            <p className="font-pixel mb-4 text-[10px] leading-none text-signal sm:text-xs">
              {kicker}
            </p>
            <h1 className="text-lg leading-tight text-bone sm:text-2xl">{title}</h1>
          </header>
          <div className="px-6 py-8 sm:px-10">{children}</div>
        </div>
        {footer && <div className="mt-8 text-center text-sm text-dust">{footer}</div>}
      </div>
    </section>
  );
}

/** A labelled field: the bitmap label over the control. */
export function AuthField({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="font-pixel mb-3 block text-[10px] leading-none text-dust sm:text-[11px]">
        {label}
      </label>
      {children}
    </div>
  );
}

/** The inputs on these screens are a size up from the rest of the site. */
export const AUTH_INPUT = "px-4 py-3.5 text-base";
