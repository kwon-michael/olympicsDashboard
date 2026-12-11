// ============================================
// The 404's easter egg: a hint about next year's Virtualympics
// ============================================
// The tease: Casualympics '27 is coming. Edit the words here; nothing else
// needs to change.
//
// How people find it: poking the critters on the 404 makes them chatter, and
// one of them points at the big lavender bunny. Poke that one five times and
// it hands over this letter. The console line is for anyone who opens the
// browser's developer tools.

export const NEXT_YEAR_LETTER = {
  title: "A letter from the meadow",
  body: [
    "Psst. You found us.",
    "The arcade's been fun. Next year, we're taking it easy.",
    "Don't tell the others.",
  ],
  signoff: "The bunnies",
  /** The arcade-style stamp at the bottom of the letter. */
  stamp: ["CASUALYMPICS '27", "COMING SOON"] as const,
  /** Printed in the browser's developer console when the 404 loads. */
  console: "Casualympics '27 is coming. Find the big lavender bunny on the grass and poke it five times.",
};

/** What the critters say when poked. One of them is the trail to the letter. */
export const CHATTER = [
  "Boing!",
  "Have you seen my carrot?",
  "We're not lost. The page is.",
  "Next year's going to be so casual.",
  "Shh, we're planning something.",
  "The big lavender bunny knows a secret.",
];

/** What the big lavender bunny says on pokes 1 to 4; the fifth opens the letter. */
export const KEEPER_LINES = [
  "Hm? You want to know a secret?",
  "Are you sure?",
  "Pinky promise not to tell?",
  "Okay, okay. One more poke.",
];

/** Which critter in the cast keeps the letter (the big lavender bunny). */
export const KEEPER_NAME = "Big lavender bunny";
