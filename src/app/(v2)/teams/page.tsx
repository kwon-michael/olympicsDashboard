// ============================================
// /teams — placeholder until the draft
// ============================================
// Nobody's on a team until opening night, so for now this is six mystery
// cards. The live roster version is in git history (before this change):
// put it back once the draft's done.

import { PageHeading, Panel } from "@/components/v2/ui";

const TEAMS = 6;
/** Every team has 4 players, and 3 of the 6 get a 5th: who is decided at the draft. */
const SLOTS = 4;

export default function TeamsPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <PageHeading kicker="THE ROSTER" title="TEAMS" />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: TEAMS }, (_, i) => (
          <Panel
            key={i}
            title={<span className="text-dust">TEAM ?</span>}
            actions={<span className="font-pixel text-[9px] text-dust/70">4–5</span>}
          >
            <ul className="space-y-1.5 text-sm" aria-label="Players to be drafted">
              {Array.from({ length: SLOTS }, (_, j) => (
                <li key={j} className="font-pixel text-[10px] leading-relaxed text-dust/70">
                  ?
                </li>
              ))}
              <li className="font-pixel text-[10px] leading-relaxed text-dust/30">? · MAYBE</li>
            </ul>
          </Panel>
        ))}
      </div>
    </div>
  );
}
