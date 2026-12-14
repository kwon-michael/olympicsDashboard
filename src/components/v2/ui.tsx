// ============================================
// Arcade controls — the Virtualympics' form and panel primitives
// ============================================
// The front door's rules, carried onto working screens: no radius, no blur,
// whole-pixel frames, the bitmap face for labels and the mono face for
// anything you read at length or type into. Buttons press into their own
// shadow (`pixel-press`), and a panel is the notched `pixel-box` frame.

import { PixelIcon, type PixelSpriteName } from "@/components/v2/pixel-icons";
import { forwardRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

type ButtonVariant = "primary" | "outline" | "danger" | "ghost";

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  // Near-black on the teal: the highest-contrast pairing the palette has.
  primary: "bg-signal text-void hover:bg-signal-bright pixel-drop",
  outline: "bg-void text-signal ring-2 ring-signal ring-inset hover:bg-signal hover:text-void pixel-drop",
  danger: "bg-[#E4572E] text-void hover:bg-[#F07050] [box-shadow:4px_4px_0_0_#8A2A12]",
  ghost: "bg-transparent text-dust hover:text-bone",
};

export const PixelButton = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: ButtonVariant;
    size?: "sm" | "md" | "lg";
    loading?: boolean;
  }
>(function PixelButton(
  { variant = "primary", size = "md", loading, className, children, disabled, ...props },
  ref
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        "pixel-press font-pixel inline-flex items-center justify-center gap-2 leading-none whitespace-nowrap",
        "disabled:cursor-not-allowed disabled:opacity-40",
        // The bitmap face gets hard to read below ~10px, so even the small
        // size stays at or above it.
        size === "sm" && "px-3 py-2.5 text-[10px]",
        size === "md" && "px-5 py-3.5 text-[11px] sm:text-xs",
        size === "lg" && "px-6 py-5 text-sm sm:text-base",
        BUTTON_VARIANTS[variant],
        className
      )}
      {...props}
    >
      {loading ? <span className="pixel-blink">...</span> : children}
    </button>
  );
});

// 16px on phones: iOS zooms the page when a smaller field is focused.
const FIELD =
  "w-full bg-void px-3 py-3 text-base text-bone sm:py-2 sm:text-sm ring-2 ring-hairline ring-inset placeholder:text-dust/60 focus:ring-signal focus:outline-none disabled:opacity-50";

export const PixelInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function PixelInput({ className, ...props }, ref) {
    return <input ref={ref} className={cn(FIELD, className)} {...props} />;
  }
);

export const PixelSelect = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(
  function PixelSelect({ className, children, ...props }, ref) {
    return (
      <select ref={ref} className={cn(FIELD, "cursor-pointer", className)} {...props}>
        {children}
      </select>
    );
  }
);

/** A label in the bitmap face, over whatever control it labels. */
export function FieldLabel({ children, htmlFor }: { children: ReactNode; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="font-pixel mb-2 block text-[8px] leading-none text-dust">
      {children}
    </label>
  );
}

/**
 * A framed panel with an optional title bar. The frame is a box-shadow and
 * takes no layout, hence the margin: it needs 4px on every side to show.
 */
export function Panel({
  title,
  actions,
  children,
  className,
  edge,
}: {
  title?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  /** Frame colour, e.g. a team's colour. Defaults to hairline. */
  edge?: string;
}) {
  return (
    <section
      className={cn("pixel-box m-1 bg-panel", className)}
      style={edge ? ({ "--pixel-edge": edge } as React.CSSProperties) : undefined}
    >
      {(title || actions) && (
        <header className="flex flex-wrap items-center justify-between gap-3 border-b-4 border-hairline px-4 py-3">
          {title && (
            <h2 className="flex items-center gap-2 text-[9px] leading-none text-bone sm:text-[11px]">
              <span className="text-signal-deep" aria-hidden>
                &gt;
              </span>
              {title}
            </h2>
          )}
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

/** One line of feedback: an error from the server, or a note. */
export function Notice({
  tone = "error",
  children,
  onDismiss,
}: {
  tone?: "error" | "info" | "warn";
  children: ReactNode;
  onDismiss?: () => void;
}) {
  const tones = {
    error: "text-[#F07050] ring-[#E4572E]",
    info: "text-signal ring-signal-deep",
    warn: "text-[#F2C14E] ring-[#F2C14E]",
  };
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn("flex items-start justify-between gap-3 bg-void px-3 py-2 text-xs leading-relaxed ring-2 ring-inset", tones[tone])}
    >
      <span>{children}</span>
      {onDismiss && (
        <button onClick={onDismiss} className="font-pixel text-[8px] text-dust hover:text-bone" aria-label="Dismiss">
          X
        </button>
      )}
    </div>
  );
}

/** A team's colour as a hard square. */
export function TeamSwatch({ color, className }: { color: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("inline-block h-3 w-3 shrink-0", className)}
      style={{ backgroundColor: color }}
    />
  );
}

/** The page heading every inner page opens with. */
export function PageHeading({ kicker, title, children }: { kicker?: string; title: string; children?: ReactNode }) {
  return (
    <div className="mb-8">
      {kicker && (
        <p className="font-pixel mb-3 text-[8px] leading-none text-dust sm:text-[9px]">{kicker}</p>
      )}
      <h1 className="text-base leading-tight text-bone sm:text-2xl">{title}</h1>
      {children && <div className="mt-4 text-sm leading-relaxed text-dust">{children}</div>}
    </div>
  );
}

/** A big, centred "nothing here yet" panel for a page with nothing to show. */
export function EmptyState({ sprite, title, children }: { sprite: PixelSpriteName; title: string; children?: ReactNode }) {
  return (
    <div role="status" className="pixel-box m-1 flex flex-col items-center gap-5 bg-panel px-6 py-16 text-center sm:py-20">
      <PixelIcon name={sprite} className="h-12 w-12 text-dust/60 sm:h-16 sm:w-16" />
      <p className="font-pixel text-xs leading-relaxed text-bone sm:text-base">{title}</p>
      {children && <p className="text-sm tracking-widest text-dust sm:text-base">{children}</p>}
    </div>
  );
}

/** A placeholder block while live data loads. */
export function LoadingBlock({ label = "LOADING" }: { label?: string }) {
  return (
    <p className="font-pixel pixel-blink py-10 text-center text-[9px] leading-none text-dust">
      {label}...
    </p>
  );
}
