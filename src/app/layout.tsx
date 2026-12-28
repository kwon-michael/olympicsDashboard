import type { Metadata } from "next";
import {
  Oswald,
  Plus_Jakarta_Sans,
  JetBrains_Mono,
  Press_Start_2P,
} from "next/font/google";
import "./globals.css";
import { QueryProvider } from "@/components/providers/query-provider";
import { AuthProvider } from "@/components/providers/auth-provider";
import { NavigationProgress } from "@/components/layout/navigation-progress";

// ============================================
// Root layout — the document, and nothing else
// ============================================
// The site is the Virtualympics. Its pages live in two route groups with a
// layout each, so the chrome belongs to them rather than to the document:
//
//   (v2)       the site itself — the front door, the public pages, the
//              captain and admin screens, and the sign-in flow.
//
// This file owns the things a *document* has exactly one of: the html/body
// element, the fonts, and the providers (auth, query cache). Realtime is
// per-page, through useLive (lib/vo/live.ts).

const oswald = Oswald({
  variable: "--font-display",
  subsets: ["latin"],
  display: "swap",
});

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-body",
  subsets: ["latin"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  display: "swap",
});

// The Virtualympics is a gaming event, and its front door is an arcade
// cabinet (see app/(v2)). Press Start 2P is the bitmap face that look is built
// out of: one weight, every glyph on a square grid, no curves anywhere. It is
// loaded here because fonts belong to the document, but nothing on the 2026
// site asks for it — Next only serves it to routes that use `font-pixel`.
//
// It is a *display* face and the arcade pages treat it as one: headings,
// labels, buttons and score-board copy. Anything longer than a line stays in
// the mono face, which reads as a terminal next to it and stays legible.
const pressStart = Press_Start_2P({
  variable: "--font-pixel",
  subsets: ["latin"],
  weight: "400",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Virtualympics™",
  description:
    "The Virtualympics™ — six teams, thirty players, one week of games. Live standings, drafts and results.",
  keywords: ["virtualympics", "casualympics", "gaming", "leaderboard"],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // The boot screen's script stamps data-booted on <html> before React loads,
    // on purpose, so this element is let off the mismatch check.
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${oswald.variable} ${plusJakarta.variable} ${jetbrainsMono.variable} ${pressStart.variable} antialiased`}
        suppressHydrationWarning
      >
        <QueryProvider>
          <AuthProvider>
            <NavigationProgress />
            {children}
          </AuthProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
