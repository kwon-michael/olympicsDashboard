// ============================================
// The cozy 404's sprites and cast
// ============================================
// Shared by the page (app/not-found.tsx, a server component, for the
// scenery) and MeadowCast (a client component, for the critters you can
// poke). Plain module: no hooks, so both can import it.

// ---- Sprites ----
//
// Each sprite is rows of characters; each character is a colour from the
// sprite's palette ("." is empty). Outlines are a soft brown rather than black,
// which is most of what makes pixel art read as cute rather than retro-hard.

export type Palette = Record<string, string>;

const OUTLINE = "#6B4E3D";
const EYE = "#3A2A22";
const CHEEK = "#FF9EAE";
const NOSE = "#F47C9C";

export const BUNNY = [
  "...OO....OO...",
  "..OWWO..OWWO..",
  "..OWPO..OPWO..",
  "..OWPO..OPWO..",
  "..OWWO..OWWO..",
  "..OOWWOOWWOO..",
  ".OWWWWWWWWWWO.",
  "OWWWWWWWWWWWWO",
  "OWWKWWWWWWKWWO",
  "OWCCWWNNWWCCWO",
  "OWWWWWWWWWWWWO",
  ".OWWWWWWWWWWO.",
  "..OWWOOOOWWO..",
  "...OO....OO...",
];

export const CAT = [
  ".O..........O.",
  ".OO........OO.",
  ".OYO......OYO.",
  ".OYYOOOOOOYYO.",
  "OYYYYYYYYYYYYO",
  "OYYKYYYYYYKYYO",
  "OYCCYYNNYYCCYO",
  "OYYYYYOOYYYYYO",
  ".OYYYYYYYYYYO.",
  "..OYYOOOOYYO..",
  "...OO....OO...",
];

export const CHICK = [
  "....OO....",
  "...OYYO...",
  "..OYYYYO..",
  ".OYKYYKYO.",
  ".OCYAAYCO.",
  ".OYYYYYYO.",
  "OYYYYYYYYO",
  "OYYYYYYYYO",
  ".OOYYYYOO.",
  "...A..A...",
];

export const FROG = [
  "..OOO....OOO..",
  ".OWKWO..OWKWO.",
  ".OWWWOOOOWWWO.",
  "OGGGGGGGGGGGGO",
  "OGCCGGGGGGCCGO",
  "OGGGOOOOOOGGGO",
  "OGGGGGGGGGGGGO",
  ".OGGGGGGGGGGO.",
  "..OOOOOOOOOO..",
];

export const FLOWER = [
  ".PP.PP.",
  "PPPPPPP",
  ".PPYPP.",
  "PPPPPPP",
  ".PP.PP.",
  "...G...",
  "..GG...",
  "...G...",
];

export const HEART = [".HH.HH.", "HHHHHHH", "HHHHHHH", ".HHHHH.", "..HHH..", "...H..."];

export const BUNNY_COLOURS: Palette[] = [
  { W: "#FFFFFF", P: "#FFC6D9" },
  { W: "#F3DDBF", P: "#FFC6D9" },
  { W: "#E9E4F7", P: "#FFC6D9" },
  { W: "#FFE9EF", P: "#FFB0C8" },
];

export function Sprite({
  rows,
  palette,
  className,
  style,
}: {
  rows: string[];
  palette: Palette;
  className?: string;
  style?: React.CSSProperties;
}) {
  const colours: Palette = { O: OUTLINE, K: EYE, C: CHEEK, N: NOSE, ...palette };
  const width = Math.max(...rows.map((r) => r.length));
  // Merge each row's runs of one colour into a single rect.
  const rects: { x: number; y: number; w: number; fill: string }[] = [];
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      let end = x + 1;
      while (end < row.length && row[end] === ch) end++;
      if (ch !== "." && colours[ch]) rects.push({ x, y, w: end - x, fill: colours[ch] });
      x = end;
    }
  });
  return (
    <svg
      viewBox={`0 0 ${width} ${rows.length}`}
      className={className}
      style={{ imageRendering: "pixelated", ...style }}
      shapeRendering="crispEdges"
      aria-hidden
    >
      {rects.map((r) => (
        <rect key={`${r.x}:${r.y}`} x={r.x} y={r.y} width={r.w} height={1} fill={r.fill} />
      ))}
    </svg>
  );
}

// ---- The meadow's cast, left to right ----

export const CAST: { name: string; rows: string[]; palette: Palette; size: string; left: string; motion: string; delay: string }[] = [
  { name: "White bunny", rows: BUNNY, palette: BUNNY_COLOURS[0], size: "w-20 sm:w-28", left: "4%", motion: "cozy-hop", delay: "0s" },
  { name: "Chick", rows: CHICK, palette: { Y: "#FFE680", A: "#FFA94D" }, size: "w-12 sm:w-16", left: "15%", motion: "cozy-bob", delay: "0.4s" },
  { name: "Tan bunny", rows: BUNNY, palette: BUNNY_COLOURS[1], size: "w-14 sm:w-20", left: "24%", motion: "cozy-hop", delay: "0.7s" },
  { name: "Cat", rows: CAT, palette: { Y: "#FFC48C" }, size: "w-20 sm:w-28", left: "37%", motion: "cozy-sway", delay: "0s" },
  { name: "Big lavender bunny", rows: BUNNY, palette: BUNNY_COLOURS[2], size: "w-20 sm:w-28", left: "52%", motion: "cozy-hop", delay: "0.3s" },
  { name: "Frog", rows: FROG, palette: { G: "#9BE29B", W: "#FFFFFF" }, size: "w-20 sm:w-28", left: "67%", motion: "cozy-bob", delay: "1s" },
  { name: "Pink bunny", rows: BUNNY, palette: BUNNY_COLOURS[3], size: "w-12 sm:w-16", left: "80%", motion: "cozy-hop", delay: "1.2s" },
  { name: "Little white bunny", rows: BUNNY, palette: BUNNY_COLOURS[0], size: "w-14 sm:w-20", left: "89%", motion: "cozy-hop", delay: "0.5s" },
];

export const BACK_ROW = [
  { left: "10%", delay: "0.9s" },
  { left: "30%", delay: "0.2s" },
  { left: "45%", delay: "1.4s" },
  { left: "61%", delay: "0.6s" },
  { left: "74%", delay: "1.8s" },
  { left: "95%", delay: "1.1s" },
];

export const FLOWERS = ["8%", "19%", "31%", "45%", "60%", "74%", "86%", "95%"];
export const FLOWER_COLOURS = ["#FF9EC4", "#B9A6FF", "#FFD166", "#8FD3FF"];
